import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { levelRoutes } from '../../src/routes/levels.js';

const prisma = new PrismaClient();

describe('GET /api/levels/:id', () => {
  const app = Fastify();
  app.decorate('prisma', prisma);
  app.register(levelRoutes);
  beforeAll(async () => { await app.ready(); });
  beforeEach(async () => {
    await prisma.tile.deleteMany();
    await prisma.collisionShape.deleteMany();
    await prisma.level.deleteMany();
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it('returns level with tiles ordered by zIndex and includes layers', async () => {
    const level = await prisma.level.create({ data: { name: 'L', authorName: 'a' } });
    const mainLayer = await prisma.layer.create({ data: { levelId: level.id, name: 'Main', order: 0 } });
    await prisma.level.update({ where: { id: level.id }, data: { spawnLayerId: mainLayer.id } });
    await prisma.tile.create({ data: { levelId: level.id, layerId: mainLayer.id,
      x: 0, y: 0, width: 1, height: 1, imageKey: 'k1', prompt: 'p', zIndex: 1 } });
    await prisma.tile.create({ data: { levelId: level.id, layerId: mainLayer.id,
      x: 0, y: 0, width: 1, height: 1, imageKey: 'k2', prompt: 'p', zIndex: 0 } });
    await prisma.collisionShape.create({ data: { levelId: level.id, layerId: mainLayer.id,
      type: 'WALL', vertices: [[0,0],[1,0],[1,1]] } });

    const res = await app.inject({ method: 'GET', url: `/api/levels/${level.id}` });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.id).toBe(level.id);
    expect(body.layers).toHaveLength(1);
    expect(body.layers[0].name).toBe('Main');
    expect(body.tiles).toHaveLength(2);
    expect(body.tiles[0].zIndex).toBe(0);
    expect(body.tiles[1].zIndex).toBe(1);
    expect(body.collisionShapes).toHaveLength(1);
  });

  it('returns 404 for unknown id', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/levels/no-such-id' });
    expect(res.statusCode).toBe(404);
  });
});
