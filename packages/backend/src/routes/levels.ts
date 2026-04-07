import type { FastifyInstance } from 'fastify';

export async function levelRoutes(app: FastifyInstance) {
  const prisma = app.prisma;

  app.get('/api/projects/:projectId/levels', async (request) => {
    const { projectId } = request.params as { projectId: string };
    return prisma.level.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
    });
  });

  app.post('/api/projects/:projectId/levels', {
    schema: {
      body: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string' } },
      },
    },
  }, async (request, reply) => {
    const { projectId } = request.params as { projectId: string };
    const { name } = request.body as { name: string };
    const level = await prisma.level.create({ data: { name, projectId } });
    return reply.status(201).send(level);
  });
}
