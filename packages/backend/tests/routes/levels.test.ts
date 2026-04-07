import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { projectRoutes } from '../../src/routes/projects.js';
import { levelRoutes } from '../../src/routes/levels.js';

const prisma = new PrismaClient();

describe('Level routes', () => {
  const app = Fastify();
  app.decorate('prisma', prisma);
  app.register(projectRoutes);
  app.register(levelRoutes);

  let projectId: string;

  beforeAll(async () => {
    await app.ready();
    const res = await app.inject({
      method: 'POST', url: '/api/projects',
      payload: { name: 'Test Project', stylePrompt: 'test style' },
    });
    projectId = res.json().id;
  });

  afterAll(async () => {
    await prisma.project.deleteMany();
    await prisma.$disconnect();
    await app.close();
  });

  it('POST /api/projects/:projectId/levels creates a level', async () => {
    const res = await app.inject({
      method: 'POST', url: `/api/projects/${projectId}/levels`,
      payload: { name: 'Forest Level' },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().name).toBe('Forest Level');
    expect(res.json().projectId).toBe(projectId);
  });

  it('GET /api/projects/:projectId/levels lists levels', async () => {
    const res = await app.inject({
      method: 'GET', url: `/api/projects/${projectId}/levels`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().length).toBeGreaterThanOrEqual(1);
  });
});
