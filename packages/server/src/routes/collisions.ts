import type { FastifyInstance } from 'fastify';

export async function collisionRoutes(app: FastifyInstance) {
  const prisma = app.prisma;

  app.get('/api/levels/:levelId/collisions', async (request) => {
    const { levelId } = request.params as { levelId: string };
    const { viewport } = request.query as { viewport?: string };

    if (viewport) {
      const [x1, y1, x2, y2] = viewport.split(',').map(Number);
      const shapes = await prisma.collisionShape.findMany({ where: { levelId } });
      return shapes.filter((shape) => {
        const verts = shape.vertices as [number, number][];
        const xs = verts.map((v) => v[0]);
        const ys = verts.map((v) => v[1]);
        const minX = Math.min(...xs), maxX = Math.max(...xs);
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        return maxX > x1 && minX < x2 && maxY > y1 && minY < y2;
      });
    }

    return prisma.collisionShape.findMany({ where: { levelId } });
  });

  app.post('/api/levels/:levelId/collisions', {
    schema: {
      body: {
        type: 'object',
        required: ['type', 'vertices', 'layerId'],
        properties: {
          type: { type: 'string', enum: ['WALL', 'HAZARD', 'WATER', 'EXIT'] },
          layerId: { type: 'string', minLength: 1 },
          vertices: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
          metadata: { type: 'object' },
        },
      },
    },
  }, async (request, reply) => {
    const { levelId } = request.params as { levelId: string };
    const { type, layerId, vertices, metadata } = request.body as {
      type: 'WALL' | 'HAZARD' | 'WATER' | 'EXIT';
      layerId: string;
      vertices: [number, number][];
      metadata?: Record<string, unknown>;
    };
    const layer = await prisma.layer.findUnique({ where: { id: layerId }, select: { levelId: true } });
    if (!layer || layer.levelId !== levelId) {
      return reply.code(400).send({ error: 'layerId does not belong to this level' });
    }
    const shape = await prisma.collisionShape.create({
      data: { levelId, layerId, type, vertices, metadata: (metadata ?? {}) as any },
    });
    return reply.status(201).send(shape);
  });

  app.patch('/api/collisions/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body as {
      type?: 'WALL' | 'HAZARD' | 'WATER' | 'EXIT';
      vertices?: [number, number][];
      metadata?: Record<string, unknown>;
    };
    const shape = await prisma.collisionShape.update({ where: { id }, data: data as any });
    return shape;
  });

  app.delete('/api/collisions/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    await prisma.collisionShape.delete({ where: { id } });
    return reply.status(204).send();
  });
}
