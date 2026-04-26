import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import Fastify from 'fastify';
import JSZip from 'jszip';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { levelRoutes } from '../../src/routes/levels.js';
import { GlimBundleService } from '../../src/services/glim-bundle.service.js';
import type { StorageService } from '../../src/services/storage.service.js';

const prisma = new PrismaClient();

describe('GET /api/levels/:id/export', () => {
  const app = Fastify();
  const assetStore = new Map<string, Buffer>();
  const storageStub = {
    download: async (key: string) => {
      const bytes = assetStore.get(key);
      if (!bytes) throw new Error(`Missing asset: ${key}`);
      return bytes;
    },
    upload: async (key: string, buffer: Buffer) => {
      assetStore.set(key, buffer);
      return key;
    },
    ensureBucket: async () => {},
    delete: async (key: string) => { assetStore.delete(key); },
  } as unknown as StorageService;

  const glimBundle = new GlimBundleService(storageStub);
  app.decorate('prisma', prisma);
  app.decorate('storage', storageStub);
  app.decorate('glimBundle', glimBundle);
  app.register(levelRoutes);

  beforeAll(async () => { await app.ready(); });

  beforeEach(async () => {
    assetStore.clear();
    await prisma.tile.deleteMany();
    await prisma.collisionShape.deleteMany();
    await prisma.level.deleteMany();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('returns a valid .glim zip with level.json and assets', async () => {
    const level = await prisma.level.create({
      data: {
        name: 'Test Level',
        authorName: 'tester',
        stylePrompt: 'neon',
        themePrompt: 'city',
        spawnX: 50,
        spawnY: 100,
      },
    });

    const dummyBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const imageKey = `test-tile-${level.id}`;
    assetStore.set(imageKey, dummyBytes);

    await prisma.tile.create({
      data: {
        levelId: level.id,
        x: 0, y: 0, width: 512, height: 512,
        imageKey,
        prompt: 'a tile',
        layer: 'GAME',
        zIndex: 0,
      },
    });

    await prisma.collisionShape.create({
      data: {
        levelId: level.id,
        type: 'EXIT',
        vertices: [[0, 0], [10, 0], [10, 10]],
      },
    });

    const res = await app.inject({ method: 'GET', url: `/api/levels/${level.id}/export` });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');
    expect(res.headers['content-disposition']).toContain('test-level.glim');

    const zip = await JSZip.loadAsync(res.rawPayload);
    const json = JSON.parse(await zip.file('level.json')!.async('string'));
    expect(json.version).toBe(1);
    expect(json.name).toBe('Test Level');
    expect(json.author).toBe('tester');
    expect(json.tiles).toHaveLength(1);
    expect(json.tiles[0].imageRef).toBe('assets/tile-001.webp');
    expect(json.collisionShapes[0].type).toBe('EXIT');

    const asset = await zip.file('assets/tile-001.webp')!.async('nodebuffer');
    expect(asset).toEqual(dummyBytes);
  });

  it('returns 404 for an unknown level id', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/levels/no-such-id/export' });
    expect(res.statusCode).toBe(404);
  });
});
