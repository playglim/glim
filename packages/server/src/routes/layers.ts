import type { FastifyInstance } from 'fastify';

export async function layerRoutes(app: FastifyInstance) {
  const prisma = app.prisma;

  app.post('/api/levels/:levelId/layers', {
    schema: {
      body: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string', minLength: 1 } },
      },
    },
  }, async (request, reply) => {
    const { levelId } = request.params as { levelId: string };
    const { name } = request.body as { name: string };
    const level = await prisma.level.findUnique({ where: { id: levelId }, select: { id: true } });
    if (!level) return reply.code(404).send({ error: 'Level not found' });
    const max = await prisma.layer.aggregate({ where: { levelId }, _max: { order: true } });
    const layer = await prisma.layer.create({
      data: { levelId, name, order: (max._max.order ?? -1) + 1 },
    });
    return reply.status(201).send(layer);
  });

  app.patch('/api/layers/:id', {
    schema: {
      body: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 1 },
          opacity: { type: 'number', minimum: 0, maximum: 1 },
          parallax: { type: 'number', minimum: 0 },
        },
        additionalProperties: false,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body as { name?: string; opacity?: number; parallax?: number };
    // Spawn layer invariant: parallax is locked to 1 (tiles would drift away
    // from their collision shapes otherwise).
    if (data.parallax !== undefined && data.parallax !== 1) {
      const layer = await prisma.layer.findUnique({ where: { id }, select: { levelId: true } });
      if (layer) {
        const level = await prisma.level.findUnique({
          where: { id: layer.levelId }, select: { spawnLayerId: true },
        });
        if (level?.spawnLayerId === id) {
          return reply.code(409).send({ error: 'Spawn layer is locked to parallax 1' });
        }
      }
    }
    return prisma.layer.update({ where: { id }, data });
  });

  app.get('/api/layers/:id/stats', async (request, reply) => {
    const { id } = request.params as { id: string };
    const layer = await prisma.layer.findUnique({ where: { id }, select: { id: true } });
    if (!layer) return reply.code(404).send({ error: 'Layer not found' });
    const [tiles, collisions] = await Promise.all([
      prisma.tile.count({ where: { layerId: id } }),
      prisma.collisionShape.count({ where: { layerId: id } }),
    ]);
    return { tiles, collisions };
  });

  app.post('/api/levels/:levelId/layers/reorder', {
    schema: {
      body: {
        type: 'object',
        required: ['layerIds'],
        properties: {
          layerIds: { type: 'array', items: { type: 'string' }, minItems: 1, uniqueItems: true },
        },
      },
    },
  }, async (request, reply) => {
    const { levelId } = request.params as { levelId: string };
    const { layerIds } = request.body as { layerIds: string[] };

    const existing = await prisma.layer.findMany({ where: { levelId }, select: { id: true } });
    const existingIds = new Set(existing.map((l) => l.id));
    const uniqueIds = new Set(layerIds);
    const sameSet = uniqueIds.size === layerIds.length
      && uniqueIds.size === existingIds.size
      && layerIds.every((id) => existingIds.has(id));
    if (!sameSet) {
      return reply.code(400).send({ error: 'layerIds must contain exactly the ids of all layers of the level' });
    }

    await prisma.$transaction(
      layerIds.map((id, index) => prisma.layer.update({ where: { id }, data: { order: index } })),
    );
    return prisma.layer.findMany({ where: { levelId }, orderBy: { order: 'asc' } });
  });

  app.delete('/api/layers/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const layer = await prisma.layer.findUnique({ where: { id } });
    if (!layer) return reply.code(404).send({ error: 'Layer not found' });

    const level = await prisma.level.findUnique({ where: { id: layer.levelId } });
    if (level?.spawnLayerId === id) {
      return reply.code(409).send({ error: 'Cannot delete the spawn layer; move the spawn first' });
    }
    const count = await prisma.layer.count({ where: { levelId: layer.levelId } });
    if (count <= 1) {
      return reply.code(409).send({ error: 'Cannot delete the last layer of a level' });
    }

    await prisma.layer.delete({ where: { id } });
    return reply.status(204).send();
  });
}
