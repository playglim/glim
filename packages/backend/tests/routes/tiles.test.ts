import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { projectRoutes } from '../../src/routes/projects.js';
import { levelRoutes } from '../../src/routes/levels.js';
import { tileRoutes } from '../../src/routes/tiles.js';

const prisma = new PrismaClient();

describe('Tile routes', () => {
  const app = Fastify();
  app.decorate('prisma', prisma);
  app.register(projectRoutes);
  app.register(levelRoutes);
  app.register(tileRoutes);

  let levelId: string;
  let tileId: string;

  beforeAll(async () => {
    await app.ready();

    const projectRes = await app.inject({
      method: 'POST', url: '/api/projects',
      payload: { name: 'Tile Test Project', stylePrompt: 'test style' },
    });
    const projectId = projectRes.json().id;

    const levelRes = await app.inject({
      method: 'POST', url: `/api/projects/${projectId}/levels`,
      payload: { name: 'Tile Test Level' },
    });
    levelId = levelRes.json().id;

    // Create 3 tiles at known positions
    // Tile A: x=0, y=0, 100x100
    const tileA = await prisma.tile.create({
      data: { levelId, x: 0, y: 0, width: 100, height: 100, imageKey: 'key-a', prompt: 'tile a', zIndex: 0 },
    });
    tileId = tileA.id;

    // Tile B: x=200, y=0, 100x100 (outside a viewport centred around 0,0)
    await prisma.tile.create({
      data: { levelId, x: 200, y: 0, width: 100, height: 100, imageKey: 'key-b', prompt: 'tile b', zIndex: 0 },
    });

    // Tile C: x=50, y=50, 100x100 (overlaps tile A)
    await prisma.tile.create({
      data: { levelId, x: 50, y: 50, width: 100, height: 100, imageKey: 'key-c', prompt: 'tile c', zIndex: 1 },
    });
  });

  afterAll(async () => {
    await prisma.project.deleteMany();
    await prisma.$disconnect();
    await app.close();
  });

  it('GET /api/levels/:levelId/tiles returns all tiles', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/levels/${levelId}/tiles` });
    expect(res.statusCode).toBe(200);
    const tiles = res.json();
    expect(tiles.length).toBe(3);
  });

  it('GET /api/levels/:levelId/tiles with viewport filters tiles', async () => {
    // Viewport 0,0 -> 150,150 should include tile A (0,0,100x100) and tile C (50,50,100x100)
    // but NOT tile B (200,0,100x100) since 200 >= 150
    const res = await app.inject({
      method: 'GET',
      url: `/api/levels/${levelId}/tiles?viewport=0,0,150,150`,
    });
    expect(res.statusCode).toBe(200);
    const tiles = res.json();
    expect(tiles.length).toBe(2);
    const imageKeys = tiles.map((t: { imageKey: string }) => t.imageKey);
    expect(imageKeys).toContain('key-a');
    expect(imageKeys).toContain('key-c');
    expect(imageKeys).not.toContain('key-b');
  });

  it('GET /api/tiles/:id/image returns imageKey', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/tiles/${tileId}/image` });
    expect(res.statusCode).toBe(200);
    expect(res.json().imageKey).toBe('key-a');
  });

  it('GET /api/tiles/:id/image returns 404 for unknown tile', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/tiles/nonexistent-id/image' });
    expect(res.statusCode).toBe(404);
  });

  it('DELETE /api/tiles/:id removes the tile', async () => {
    const tile = await prisma.tile.create({
      data: { levelId, x: 300, y: 300, width: 50, height: 50, imageKey: 'key-del', prompt: 'delete me', zIndex: 0 },
    });
    const res = await app.inject({ method: 'DELETE', url: `/api/tiles/${tile.id}` });
    expect(res.statusCode).toBe(204);
    const found = await prisma.tile.findUnique({ where: { id: tile.id } });
    expect(found).toBeNull();
  });
});
