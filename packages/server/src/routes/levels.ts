import type { FastifyInstance } from 'fastify';
import { fileToLevel } from '@playglim/shared';
import { randomUUID } from 'node:crypto';

export async function levelRoutes(app: FastifyInstance) {
  const prisma = app.prisma;

  app.get('/api/levels', async () => {
    return prisma.level.findMany({ orderBy: { createdAt: 'desc' } });
  });

  app.get('/api/levels/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const level = await prisma.level.findUnique({
      where: { id },
      include: {
        layers: { orderBy: { order: 'asc' } },
        tiles: { orderBy: { zIndex: 'asc' } },
        collisionShapes: true,
      },
    });
    if (!level) {
      return reply.code(404).send({ error: 'Level not found' });
    }
    return level;
  });

  app.post('/api/levels', {
    schema: {
      body: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string' },
          stylePrompt: { type: 'string' },
          themePrompt: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    const { name, stylePrompt, themePrompt } = request.body as { name: string; stylePrompt?: string; themePrompt?: string };
    const level = await prisma.$transaction(async (tx) => {
      const created = await tx.level.create({
        data: {
          name, stylePrompt: stylePrompt ?? '', themePrompt: themePrompt ?? '',
          layers: { create: { name: 'Main', order: 0 } },
        },
        include: { layers: true },
      });
      return tx.level.update({
        where: { id: created.id },
        data: { spawnLayerId: created.layers[0].id },
        include: { layers: { orderBy: { order: 'asc' } } },
      });
    });
    return reply.status(201).send(level);
  });

  app.patch('/api/levels/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body as {
      name?: string;
      stylePrompt?: string;
      themePrompt?: string;
      authorName?: string;
      spawnX?: number;
      spawnY?: number;
      spawnLayerId?: string;
      publishedAt?: string | null;
    };
    const level = await prisma.$transaction(async (tx) => {
      const updated = await tx.level.update({
        where: { id },
        data: {
          ...data,
          publishedAt: data.publishedAt === null ? null
            : data.publishedAt ? new Date(data.publishedAt) : undefined,
        },
      });
      // Spawn layer invariant: the spawn layer always renders at parallax 1,
      // otherwise tiles drift away from their collision shapes.
      if (data.spawnLayerId) {
        await tx.layer.update({ where: { id: data.spawnLayerId }, data: { parallax: 1 } });
      }
      return updated;
    });
    return level;
  });

  app.delete('/api/levels/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    await prisma.level.delete({ where: { id } });
    return reply.status(204).send();
  });

  app.get('/api/levels/:id/export', async (request, reply) => {
    const { id } = request.params as { id: string };
    const level = await prisma.level.findUnique({
      where: { id },
      include: {
        layers: { orderBy: { order: 'asc' } },
        tiles: { orderBy: { zIndex: 'asc' } },
        collisionShapes: true,
      },
    });
    if (!level) {
      return reply.code(404).send({ error: 'Level not found' });
    }
    if (!level.spawnLayerId) {
      return reply.code(409).send({ error: 'Level has no spawn layer; place a spawn point before exporting' });
    }

    const bundle = await app.glimBundle.export({
      level,
      layers: level.layers,
      tiles: level.tiles,
      collisionShapes: level.collisionShapes as unknown as Parameters<typeof app.glimBundle.export>[0]['collisionShapes'],
    });

    const slug = level.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level';
    return reply
      .header('Content-Type', 'application/zip')
      .header('Content-Disposition', `attachment; filename="${slug}.glim"`)
      .send(bundle);
  });

  app.post('/api/levels/import-url', async (request, reply) => {
    const body = request.body as { url?: string } | undefined;
    const url = body?.url;
    if (!url || typeof url !== 'string') {
      return reply.code(400).send({ error: 'url is required' });
    }

    let bundle: Buffer;
    try {
      bundle = await app.glimBundle.fetchFromUrl(url);
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }

    let parsed;
    try {
      parsed = await app.glimBundle.readAndValidate(bundle);
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }

    // Validate layer cross-references before uploading assets, so a corrupt
    // bundle cannot leave orphaned objects in storage.
    const fileLayerIds = new Set(parsed.file.layers.map((l) => l.id));
    for (const tile of parsed.file.tiles) {
      if (!fileLayerIds.has(tile.layerId)) {
        return reply.code(400).send({ error: `Tile references unknown layerId: ${tile.layerId}` });
      }
    }
    for (const cs of parsed.file.collisionShapes) {
      if (!fileLayerIds.has(cs.layerId)) {
        return reply.code(400).send({ error: `CollisionShape references unknown layerId: ${cs.layerId}` });
      }
    }
    if (!fileLayerIds.has(parsed.file.spawn.layerId)) {
      return reply.code(400).send({ error: `spawn.layerId references unknown layerId: ${parsed.file.spawn.layerId}` });
    }

    const keyMap = new Map<string, string>();
    for (const [imageRef, bytes] of parsed.assets.entries()) {
      const newKey = `imported-${randomUUID()}-${imageRef.replace(/[^a-z0-9]/gi, '-')}`;
      await app.storage.upload(newKey, bytes);
      keyMap.set(imageRef, newKey);
    }

    const inputs = fileToLevel(parsed.file, (ref) => keyMap.get(ref) ?? ref);

    // Map file-local layer ids to fresh ids
    const idMap = new Map<string, string>();
    for (const layer of inputs.layers) idMap.set(layer.id, randomUUID());

    const created = await prisma.$transaction(async (tx) => {
      // Create level with layers first (no spawnLayerId yet to avoid FK ordering issues)
      const newLevel = await tx.level.create({
        data: {
          name: inputs.level.name,
          authorName: inputs.level.authorName,
          stylePrompt: inputs.level.stylePrompt,
          themePrompt: inputs.level.themePrompt,
          spawnX: inputs.level.spawnX,
          spawnY: inputs.level.spawnY,
          layers: {
            create: inputs.layers.map((l) => ({
              id: idMap.get(l.id)!,
              name: l.name,
              order: l.order,
              opacity: l.opacity,
              parallax: l.parallax,
            })),
          },
        },
      });

      // Create tiles and collisions now that layers exist
      if (inputs.tiles.length > 0) {
        await tx.tile.createMany({
          data: inputs.tiles.map((t) => ({
            levelId: newLevel.id,
            x: t.x,
            y: t.y,
            width: t.width,
            height: t.height,
            imageKey: t.imageKey,
            prompt: t.prompt,
            zIndex: t.zIndex,
            layerId: idMap.get(t.layerId)!,
          })),
        });
      }

      if (inputs.collisionShapes.length > 0) {
        await tx.collisionShape.createMany({
          data: inputs.collisionShapes.map((c) => ({
            levelId: newLevel.id,
            type: c.type,
            layerId: idMap.get(c.layerId)!,
            vertices: c.vertices as unknown as object,
            metadata: c.metadata as unknown as object,
          })),
        });
      }

      // Set spawnLayerId after layers exist. Spawn layer invariant: the spawn
      // layer always renders at parallax 1, otherwise tiles drift away from
      // their collision shapes.
      const spawnLayerId = idMap.get(inputs.level.spawnLayerId)!;
      await tx.layer.update({ where: { id: spawnLayerId }, data: { parallax: 1 } });
      return tx.level.update({
        where: { id: newLevel.id },
        data: { spawnLayerId },
      });
    });

    return reply.code(201).send({ levelId: created.id });
  });
}
