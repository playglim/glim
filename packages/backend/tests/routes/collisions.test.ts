import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { projectRoutes } from '../../src/routes/projects.js';
import { levelRoutes } from '../../src/routes/levels.js';
import { collisionRoutes } from '../../src/routes/collisions.js';

const prisma = new PrismaClient();

describe('Collision routes', () => {
  const app = Fastify();
  app.decorate('prisma', prisma);
  app.register(projectRoutes);
  app.register(levelRoutes);
  app.register(collisionRoutes);

  let levelId: string;
  let shapeId: string;

  beforeAll(async () => {
    await app.ready();

    const projectRes = await app.inject({
      method: 'POST', url: '/api/projects',
      payload: { name: 'Collision Test Project', stylePrompt: 'test style' },
    });
    const projectId = projectRes.json().id;

    const levelRes = await app.inject({
      method: 'POST', url: `/api/projects/${projectId}/levels`,
      payload: { name: 'Collision Test Level' },
    });
    levelId = levelRes.json().id;
  });

  afterAll(async () => {
    await prisma.project.deleteMany();
    await prisma.$disconnect();
    await app.close();
  });

  it('POST /api/levels/:levelId/collisions creates a collision shape', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/levels/${levelId}/collisions`,
      payload: {
        type: 'WALL',
        vertices: [[0, 0], [100, 0], [100, 100], [0, 100]],
        metadata: { friction: 0.5 },
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.id).toBeDefined();
    expect(body.type).toBe('WALL');
    expect(body.levelId).toBe(levelId);
    shapeId = body.id;
  });

  it('GET /api/levels/:levelId/collisions lists collision shapes', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/levels/${levelId}/collisions` });
    expect(res.statusCode).toBe(200);
    const shapes = res.json();
    expect(shapes.length).toBeGreaterThanOrEqual(1);
  });

  it('PATCH /api/collisions/:id updates collision type', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/collisions/${shapeId}`,
      payload: { type: 'HAZARD' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().type).toBe('HAZARD');
  });

  it('DELETE /api/collisions/:id removes the shape', async () => {
    const res = await app.inject({ method: 'DELETE', url: `/api/collisions/${shapeId}` });
    expect(res.statusCode).toBe(204);
    const found = await prisma.collisionShape.findUnique({ where: { id: shapeId } });
    expect(found).toBeNull();
  });
});
