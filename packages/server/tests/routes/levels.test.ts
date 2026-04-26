import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { levelRoutes } from '../../src/routes/levels.js';

const prisma = new PrismaClient();

describe('Level routes', () => {
  const app = Fastify();
  app.decorate('prisma', prisma);
  app.register(levelRoutes);

  beforeAll(async () => { await app.ready(); });
  afterAll(async () => {
    await prisma.level.deleteMany();
    await prisma.$disconnect();
    await app.close();
  });

  it('POST /api/levels creates a level', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/levels',
      payload: { name: 'Forest Level', stylePrompt: 'fantasy painted style' },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.id).toBeDefined();
    expect(body.name).toBe('Forest Level');
    expect(body.stylePrompt).toBe('fantasy painted style');
  });

  it('POST /api/levels creates a level with default stylePrompt', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/levels',
      payload: { name: 'Desert Level' },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().stylePrompt).toBe('');
  });

  it('GET /api/levels lists levels', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/levels' });
    expect(res.statusCode).toBe(200);
    expect(res.json().length).toBeGreaterThanOrEqual(2);
  });

  it('PATCH /api/levels/:id updates a level', async () => {
    const createRes = await app.inject({
      method: 'POST', url: '/api/levels',
      payload: { name: 'Old Name', stylePrompt: 'old style' },
    });
    const { id } = createRes.json();
    const res = await app.inject({
      method: 'PATCH', url: `/api/levels/${id}`,
      payload: { name: 'New Name' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().name).toBe('New Name');
    expect(res.json().stylePrompt).toBe('old style');
  });

  it('PATCH /api/levels/:id accepts spawn coordinates and authorName', async () => {
    const createRes = await app.inject({
      method: 'POST', url: '/api/levels',
      payload: { name: 'Spawn Test' },
    });
    const { id } = createRes.json();
    const res = await app.inject({
      method: 'PATCH', url: `/api/levels/${id}`,
      payload: { spawnX: 100, spawnY: 200, authorName: 'alice' },
    });
    expect(res.statusCode).toBe(200);
    const updated = res.json();
    expect(updated.spawnX).toBe(100);
    expect(updated.spawnY).toBe(200);
    expect(updated.authorName).toBe('alice');
  });

  it('DELETE /api/levels/:id deletes a level', async () => {
    const createRes = await app.inject({
      method: 'POST', url: '/api/levels',
      payload: { name: 'To Delete' },
    });
    const { id } = createRes.json();
    const res = await app.inject({
      method: 'DELETE', url: `/api/levels/${id}`,
    });
    expect(res.statusCode).toBe(204);

    const getRes = await app.inject({ method: 'GET', url: '/api/levels' });
    const levels = getRes.json();
    expect(levels.find((l: any) => l.id === id)).toBeUndefined();
  });
});
