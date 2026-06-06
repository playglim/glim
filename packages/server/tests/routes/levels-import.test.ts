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
    await prisma.layer.deleteMany();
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

  it('round-trips an exported level with fresh layer ids', async () => {
    // Create a level via the API so it gets a Main layer and spawnLayerId
    const levelRes = await app.inject({
      method: 'POST', url: '/api/levels',
      payload: { name: 'Round Trip', stylePrompt: 's', themePrompt: 't' },
    });
    expect(levelRes.statusCode).toBe(201);
    const originalBody = levelRes.json();
    const originalId = originalBody.id;
    const originalLayerId = originalBody.spawnLayerId;

    // Set author/spawn fields
    await app.inject({
      method: 'PATCH', url: `/api/levels/${originalId}`,
      payload: { authorName: 'tester', spawnX: 1, spawnY: 2 },
    });

    const dummy = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const key = `roundtrip-${originalId}`;
    assetStore.set(key, dummy);

    await prisma.tile.create({
      data: {
        levelId: originalId,
        layerId: originalLayerId,
        x: 0, y: 0, width: 100, height: 100,
        imageKey: key, prompt: 'p', zIndex: 0,
      },
    });
    await prisma.collisionShape.create({
      data: {
        levelId: originalId,
        layerId: originalLayerId,
        type: 'WALL',
        vertices: [[0, 0], [1, 0], [1, 1]],
      },
    });

    const exportRes = await app.inject({
      method: 'GET',
      url: `/api/levels/${originalId}/export`,
    });
    expect(exportRes.statusCode).toBe(200);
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
        include: { layers: true, tiles: true, collisionShapes: true },
      });

      expect(imported).not.toBeNull();
      expect(imported!.name).toBe('Round Trip');
      expect(imported!.authorName).toBe('tester');
      expect(imported!.spawnX).toBe(1);

      // Imported level must have its own layers (different ids than the original)
      expect(imported!.layers).toHaveLength(1);
      expect(imported!.layers[0].id).not.toBe(originalLayerId);

      // spawnLayerId must point at the new layer
      const newLayerId = imported!.layers[0].id;
      expect(imported!.spawnLayerId).toBe(newLayerId);

      // Tiles and collisions must reference the new layer id
      expect(imported!.tiles).toHaveLength(1);
      expect(imported!.tiles[0].layerId).toBe(newLayerId);
      expect(imported!.collisionShapes).toHaveLength(1);
      expect(imported!.collisionShapes[0].type).toBe('WALL');
      expect(imported!.collisionShapes[0].layerId).toBe(newLayerId);
    } finally {
      glimBundle.fetchFromUrl = originalFetch;
    }
  });

  it('resets spawn layer parallax to 1 when bundle has a non-1 value', async () => {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    zip.file('level.json', JSON.stringify({
      version: 2,
      name: 'Bad Parallax',
      author: 'tester',
      stylePrompt: '',
      themePrompt: '',
      layers: [{ id: 'layer-a', name: 'Main', order: 0, opacity: 1, parallax: 0.4 }],
      spawn: { x: 0, y: 0, layerId: 'layer-a' },
      tiles: [],
      collisionShapes: [],
    }, null, 2));
    const bundle = await zip.generateAsync({ type: 'nodebuffer' });

    const originalFetch = glimBundle.fetchFromUrl.bind(glimBundle);
    glimBundle.fetchFromUrl = async () => bundle;
    try {
      const res = await app.inject({
        method: 'POST',
        url: '/api/levels/import-url',
        payload: { url: 'https://example.com/bad-parallax.glim' },
      });
      expect(res.statusCode).toBe(201);
      const { levelId } = JSON.parse(res.body);

      const imported = await prisma.level.findUnique({
        where: { id: levelId },
        include: { layers: true },
      });

      expect(imported).not.toBeNull();
      expect(imported!.spawnLayerId).not.toBeNull();
      const spawnLayer = imported!.layers.find((l) => l.id === imported!.spawnLayerId);
      expect(spawnLayer).not.toBeUndefined();
      expect(spawnLayer!.parallax).toBe(1);
    } finally {
      glimBundle.fetchFromUrl = originalFetch;
    }
  });

  it('rejects a bundle whose spawn references an unknown layer', async () => {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    zip.file('level.json', JSON.stringify({
      version: 2,
      name: 'Bad Spawn',
      author: 'tester',
      stylePrompt: '',
      themePrompt: '',
      layers: [{ id: 'layer-a', name: 'Main', order: 0, opacity: 1, parallax: 1 }],
      spawn: { x: 0, y: 0, layerId: 'layer-missing' },
      tiles: [],
      collisionShapes: [],
    }, null, 2));
    const bundle = await zip.generateAsync({ type: 'nodebuffer' });

    const originalFetch = glimBundle.fetchFromUrl.bind(glimBundle);
    glimBundle.fetchFromUrl = async () => bundle;
    try {
      const res = await app.inject({
        method: 'POST',
        url: '/api/levels/import-url',
        payload: { url: 'https://example.com/bad-spawn.glim' },
      });
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body).error).toContain('spawn.layerId');
      expect(await prisma.level.count()).toBe(0);
    } finally {
      glimBundle.fetchFromUrl = originalFetch;
    }
  });
});
