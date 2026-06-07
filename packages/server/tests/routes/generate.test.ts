import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';

describe('generate routes — configuration errors', () => {
  let app: FastifyInstance;
  let prisma: PrismaClient;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    prisma = new PrismaClient();

    const { AiFactory } = await import('../../src/ai/factory.js');
    const { generateRoutes } = await import('../../src/routes/generate.js');
    const { StorageService } = await import('../../src/services/storage.service.js');
    const { ImageComposerService } = await import('../../src/services/image-composer.service.js');

    app = Fastify();
    app.decorate('prisma', prisma);
    app.decorate('aiFactory', new AiFactory(prisma));
    app.decorate(
      'storage',
      new StorageService({
        endPoint: 'localhost',
        port: 9000,
        accessKey: 'minioadmin',
        secretKey: 'minioadmin',
        bucket: 'test-bucket',
      }),
    );
    app.decorate('imageComposer', new ImageComposerService());
    await app.register(generateRoutes);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.aiProviderCredential.deleteMany();
    await prisma.aiSettings.deleteMany();
  });

  it('POST /api/generate/prompt returns 400 ProvidersNotConfigured when nothing set', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate/prompt',
      payload: {
        userDescription: 'a cave',
        colorMap: {},
        stylePrompt: 'pixel art',
        themePrompt: 'dungeon',
        sceneMode: 'playable',
      },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.error).toBe('ProvidersNotConfigured');
    expect(body.missing).toEqual(expect.arrayContaining(['text', 'image']));
  });

  it('POST /api/generate/prompt returns 400 when credentials missing', async () => {
    await prisma.aiSettings.create({
      data: {
        id: 1,
        textProviderId: 'gemini',
        textModel: 'gemini-3.5-flash',
        imageProviderId: 'gemini',
        imageModel: 'gemini-3.1-flash-image',
      },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate/prompt',
      payload: {
        userDescription: 'a cave',
        colorMap: {},
        stylePrompt: 'pixel art',
        themePrompt: 'dungeon',
        sceneMode: 'playable',
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().missing).toContain('credential:gemini');
  });
});

describe('generate prompt — sceneMode', () => {
  let app: FastifyInstance;
  let prisma: PrismaClient;
  let received: Record<string, unknown> | null;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    prisma = new PrismaClient();
    const { generateRoutes } = await import('../../src/routes/generate.js');
    const { StorageService } = await import('../../src/services/storage.service.js');
    const { ImageComposerService } = await import('../../src/services/image-composer.service.js');

    received = null;
    app = Fastify();
    app.decorate('prisma', prisma);
    app.decorate('aiFactory', {
      create: async () => ({
        processPrompt: async (params: Record<string, unknown>) => {
          received = params;
          return 'processed';
        },
      }),
    } as never);
    app.decorate('storage', new StorageService({
      endPoint: 'localhost', port: 9000,
      accessKey: 'minioadmin', secretKey: 'minioadmin', bucket: 'test-bucket',
    }));
    app.decorate('imageComposer', new ImageComposerService());
    await app.register(generateRoutes);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(() => {
    received = null;
  });

  it('returns 400 when sceneMode is missing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate/prompt',
      payload: { userDescription: 'a cave', colorMap: {}, stylePrompt: 'p', themePrompt: 't' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('returns 400 when sceneMode is invalid', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate/prompt',
      payload: {
        userDescription: 'a cave', colorMap: {},
        stylePrompt: 'p', themePrompt: 't', sceneMode: 'cinematic',
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it('forwards sceneMode to the AI service', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate/prompt',
      payload: {
        userDescription: 'a cave', colorMap: {},
        stylePrompt: 'p', themePrompt: 't', sceneMode: 'decoration',
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ processedPrompt: 'processed' });
    expect(received).toMatchObject({ sceneMode: 'decoration' });
  });
});
