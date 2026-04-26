import type { FastifyInstance } from 'fastify';

export async function levelRoutes(app: FastifyInstance) {
  const prisma = app.prisma;

  app.get('/api/levels', async () => {
    return prisma.level.findMany({ orderBy: { createdAt: 'desc' } });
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
    const level = await prisma.level.create({
      data: { name, stylePrompt: stylePrompt ?? '', themePrompt: themePrompt ?? '' },
    });
    return reply.status(201).send(level);
  });

  app.patch('/api/levels/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body as { name?: string; stylePrompt?: string; themePrompt?: string };
    const level = await prisma.level.update({ where: { id }, data });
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
}
