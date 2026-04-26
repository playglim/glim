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
}
