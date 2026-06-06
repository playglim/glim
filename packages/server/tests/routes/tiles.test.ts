import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import sharp from 'sharp';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { levelRoutes } from '../../src/routes/levels.js';
import { tileRoutes } from '../../src/routes/tiles.js';

const prisma = new PrismaClient();

describe('Tile routes', () => {
  const app = Fastify();
  const stubPng = Buffer.from([]);
  const storageStub = {
    download: async (_key: string) => stubPng,
  };
  app.decorate('prisma', prisma);
  app.decorate('storage', storageStub as never);
  app.register(levelRoutes);
  app.register(tileRoutes);

  let levelId: string;
  let tileId: string;
  let stubPngLocal: Buffer;

  beforeAll(async () => {
    await app.ready();
    stubPngLocal = await sharp({
      create: { width: 1, height: 1, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 255 } },
    }).png().toBuffer();
    storageStub.download = async () => stubPngLocal;

    const levelRes = await app.inject({
      method: 'POST', url: '/api/levels',
      payload: { name: 'Tile Test Level', stylePrompt: 'test style' },
    });
    const levelBody = levelRes.json();
    levelId = levelBody.id;
    const layerId = levelBody.spawnLayerId;

    // Create 3 tiles at known positions
    // Tile A: x=0, y=0, 100x100
    const tileA = await prisma.tile.create({
      data: { levelId, layerId, x: 0, y: 0, width: 100, height: 100, imageKey: 'key-a', prompt: 'tile a', zIndex: 0 },
    });
    tileId = tileA.id;

    // Tile B: x=200, y=0, 100x100 (outside a viewport centred around 0,0)
    await prisma.tile.create({
      data: { levelId, layerId, x: 200, y: 0, width: 100, height: 100, imageKey: 'key-b', prompt: 'tile b', zIndex: 0 },
    });

    // Tile C: x=50, y=50, 100x100 (overlaps tile A)
    await prisma.tile.create({
      data: { levelId, layerId, x: 50, y: 50, width: 100, height: 100, imageKey: 'key-c', prompt: 'tile c', zIndex: 1 },
    });
  });

  afterAll(async () => {
    await prisma.level.deleteMany();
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

  it('GET /api/tiles/:id/image.png serves the PNG from storage', async () => {
    const res = await app.inject({ method: 'GET', url: `/api/tiles/${tileId}/image.png` });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/png');
    expect(res.rawPayload.length).toBe(stubPngLocal.length);
  });

  it('GET /api/tiles/:id/image.png returns 404 for unknown tile', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/tiles/nonexistent-id/image.png' });
    expect(res.statusCode).toBe(404);
  });

  it('DELETE /api/tiles/:id removes the tile', async () => {
    const level = await prisma.level.findFirst({ where: { id: levelId }, include: { layers: true } });
    const layerId = level!.layers[0].id;
    const tile = await prisma.tile.create({
      data: { levelId, layerId, x: 300, y: 300, width: 50, height: 50, imageKey: 'key-del', prompt: 'delete me', zIndex: 0 },
    });
    const res = await app.inject({ method: 'DELETE', url: `/api/tiles/${tile.id}` });
    expect(res.statusCode).toBe(204);
    const found = await prisma.tile.findUnique({ where: { id: tile.id } });
    expect(found).toBeNull();
  });
});
