import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { projectRoutes } from '../../src/routes/projects.js';

const prisma = new PrismaClient();

describe('Project routes', () => {
  const app = Fastify();
  app.decorate('prisma', prisma);
  app.register(projectRoutes);

  beforeAll(async () => { await app.ready(); });
  afterAll(async () => {
    await prisma.project.deleteMany();
    await prisma.$disconnect();
    await app.close();
  });

  it('POST /api/projects creates a project', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/projects',
      payload: { name: 'Test World', stylePrompt: 'fantasy painted style' },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.id).toBeDefined();
    expect(body.name).toBe('Test World');
    expect(body.stylePrompt).toBe('fantasy painted style');
  });

  it('GET /api/projects lists projects', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/projects' });
    expect(res.statusCode).toBe(200);
    expect(res.json().length).toBeGreaterThanOrEqual(1);
  });

  it('PATCH /api/projects/:id updates a project', async () => {
    const createRes = await app.inject({
      method: 'POST', url: '/api/projects',
      payload: { name: 'Old Name', stylePrompt: 'old style' },
    });
    const { id } = createRes.json();
    const res = await app.inject({
      method: 'PATCH', url: `/api/projects/${id}`,
      payload: { name: 'New Name' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().name).toBe('New Name');
    expect(res.json().stylePrompt).toBe('old style');
  });
});
