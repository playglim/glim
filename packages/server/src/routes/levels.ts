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
    const level = await prisma.level.update({
      where: { id },
      data: {
        ...data,
        publishedAt: data.publishedAt === null ? null
          : data.publishedAt ? new Date(data.publishedAt) : undefined,
      },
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
      include: { tiles: { orderBy: { zIndex: 'asc' } }, collisionShapes: true },
    });
    if (!level) {
      return reply.code(404).send({ error: 'Level not found' });
    }

    const bundle = await app.glimBundle.export({
      level,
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

    const keyMap = new Map<string, string>();
    for (const [imageRef, bytes] of parsed.assets.entries()) {
      const newKey = `imported-${randomUUID()}-${imageRef.replace(/[^a-z0-9]/gi, '-')}`;
      await app.storage.upload(newKey, bytes);
      keyMap.set(imageRef, newKey);
    }

    const inputs = fileToLevel(parsed.file, (ref) => keyMap.get(ref) ?? ref);

    const created = await prisma.level.create({
      data: {
        ...inputs.level,
        tiles: { create: inputs.tiles },
        collisionShapes: { create: inputs.collisionShapes.map((c) => ({
          type: c.type,
          vertices: c.vertices as unknown as object,
          metadata: c.metadata as unknown as object,
        })) },
      },
    });

    return reply.code(201).send({ levelId: created.id });
  });
}
