import type { FastifyInstance } from 'fastify';

export async function tileRoutes(app: FastifyInstance) {
  const prisma = app.prisma;

  app.get('/api/levels/:levelId/tiles', async (request) => {
    const { levelId } = request.params as { levelId: string };
    const { viewport } = request.query as { viewport?: string };

    if (viewport) {
      const [x1, y1, x2, y2] = viewport.split(',').map(Number);
      return prisma.$queryRaw`
        SELECT * FROM "Tile"
        WHERE "levelId" = ${levelId}
          AND x < ${x2} AND x + width > ${x1}
          AND y < ${y2} AND y + height > ${y1}
        ORDER BY "zIndex" ASC, "createdAt" ASC
      `;
    }

    return prisma.tile.findMany({
      where: { levelId },
      orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
    });
  });

  app.get('/api/tiles/:id/image.png', async (request, reply) => {
    const { id } = request.params as { id: string };
    const tile = await prisma.tile.findUnique({ where: { id } });
    if (!tile) return reply.status(404).send({ error: 'Tile not found' });
    const imageBuffer = await app.storage.download(tile.imageKey);
    return reply
      .type('image/png')
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .send(imageBuffer);
  });

  app.delete('/api/tiles/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    await prisma.tile.delete({ where: { id } });
    return reply.status(204).send();
  });
}
