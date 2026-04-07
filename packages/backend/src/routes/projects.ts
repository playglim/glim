import type { FastifyInstance } from 'fastify';

export async function projectRoutes(app: FastifyInstance) {
  const prisma = app.prisma;

  app.get('/api/projects', async () => {
    return prisma.project.findMany({ orderBy: { createdAt: 'desc' } });
  });

  app.post('/api/projects', {
    schema: {
      body: {
        type: 'object',
        required: ['name', 'stylePrompt'],
        properties: {
          name: { type: 'string' },
          stylePrompt: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    const { name, stylePrompt } = request.body as { name: string; stylePrompt: string };
    const project = await prisma.project.create({ data: { name, stylePrompt } });
    return reply.status(201).send(project);
  });

  app.patch('/api/projects/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body as { name?: string; stylePrompt?: string };
    const project = await prisma.project.update({ where: { id }, data });
    return project;
  });
}
