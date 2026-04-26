import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { levelRoutes } from '../../src/routes/levels.js';
import { GlimBundleService } from '../../src/services/glim-bundle.service.js';
import type { StorageService } from '../../src/services/storage.service.js';

const prisma = new PrismaClient();

describe('POST /api/levels/import-url', () => {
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

  it('rejects missing url', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/levels/import-url', payload: {} });
    expect(res.statusCode).toBe(400);
  });

  it('rejects http:// url (https only)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/levels/import-url',
      payload: { url: 'http://example.com/x.glim' },
    });
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).error).toContain('https');
  });

  it('round-trips an exported level', async () => {
    const original = await prisma.level.create({
      data: {
        name: 'Round Trip',
        authorName: 'tester',
        stylePrompt: 's',
        themePrompt: 't',
        spawnX: 1,
        spawnY: 2,
      },
    });
    const dummy = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const key = `roundtrip-${original.id}`;
    assetStore.set(key, dummy);
    await prisma.tile.create({
      data: { levelId: original.id, x: 0, y: 0, width: 100, height: 100,
        imageKey: key, prompt: 'p', layer: 'GAME', zIndex: 0 },
    });
    await prisma.collisionShape.create({
      data: { levelId: original.id, type: 'WALL', vertices: [[0,0],[1,0],[1,1]] },
    });

    const exportRes = await app.inject({
      method: 'GET',
      url: `/api/levels/${original.id}/export`,
    });
    const bundle = exportRes.rawPayload;

    const originalFetch = glimBundle.fetchFromUrl.bind(glimBundle);
    glimBundle.fetchFromUrl = async () => bundle;

    try {
      const importRes = await app.inject({
        method: 'POST',
        url: '/api/levels/import-url',
        payload: { url: 'https://example.com/test.glim' },
      });
      expect(importRes.statusCode).toBe(201);
      const { levelId: importedId } = JSON.parse(importRes.body);

      const imported = await prisma.level.findUnique({
        where: { id: importedId },
        include: { tiles: true, collisionShapes: true },
      });

      expect(imported).not.toBeNull();
      expect(imported!.name).toBe('Round Trip');
      expect(imported!.authorName).toBe('tester');
      expect(imported!.spawnX).toBe(1);
      expect(imported!.tiles).toHaveLength(1);
      expect(imported!.tiles[0].layer).toBe('GAME');
      expect(imported!.collisionShapes).toHaveLength(1);
      expect(imported!.collisionShapes[0].type).toBe('WALL');
    } finally {
      glimBundle.fetchFromUrl = originalFetch;
    }
  });
});
