import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';

describe('settings routes', () => {
  let app: FastifyInstance;
  let prisma: PrismaClient;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    prisma = new PrismaClient();

    const { AiFactory } = await import('../../src/ai/factory.js');
    const { settingsRoutes } = await import('../../src/routes/settings.js');

    app = Fastify();
    app.decorate('prisma', prisma);
    app.decorate('aiFactory', new AiFactory(prisma));
    await app.register(settingsRoutes);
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

  it('GET /api/settings/ai/providers returns registry metadata', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/settings/ai/providers' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.map((p: any) => p.id).sort()).toEqual(['gemini', 'openai']);
    expect(body[0]).toHaveProperty('models');
    expect(body[0]).toHaveProperty('supportedOutputSizes');
  });

  it('GET /api/settings/ai reports no credentials initially', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/settings/ai' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.active.text).toBeNull();
    expect(body.active.image).toBeNull();
    expect(body.credentials.every((c: any) => c.configured === false)).toBe(true);
  });

  it('PUT credential then GET reports configured=true, no ciphertext leaked', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/settings/ai/credentials/gemini',
      payload: { apiKey: 'real-key' },
    });
    const res = await app.inject({ method: 'GET', url: '/api/settings/ai' });
    const body = res.json();
    const gem = body.credentials.find((c: any) => c.providerId === 'gemini');
    expect(gem.configured).toBe(true);
    expect(JSON.stringify(body)).not.toContain('real-key');
    expect(JSON.stringify(body)).not.toMatch(/ciphertext/i);
  });

  it('DELETE credential removes it', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/settings/ai/credentials/gemini',
      payload: { apiKey: 'real-key' },
    });
    await app.inject({ method: 'DELETE', url: '/api/settings/ai/credentials/gemini' });
    const res = await app.inject({ method: 'GET', url: '/api/settings/ai' });
    const body = res.json();
    const gem = body.credentials.find((c: any) => c.providerId === 'gemini');
    expect(gem.configured).toBe(false);
  });

  it('PUT /active rejects unknown providerId', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/settings/ai/active',
      payload: { text: { providerId: 'nope', model: 'x' } },
    });
    expect(res.statusCode).toBe(400);
  });

  it('PUT /active rejects model not belonging to provider+kind', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/settings/ai/active',
      payload: {
        text: { providerId: 'gemini', model: 'gpt-image-2' },
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it('PUT /active persists a valid selection', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/settings/ai/active',
      payload: {
        text: { providerId: 'gemini', model: 'gemini-3.5-flash' },
        image: { providerId: 'openai', model: 'gpt-image-2' },
      },
    });
    expect(res.statusCode).toBe(204);
    const getRes = await app.inject({ method: 'GET', url: '/api/settings/ai' });
    const body = getRes.json();
    expect(body.active.text).toEqual({ providerId: 'gemini', model: 'gemini-3.5-flash' });
    expect(body.active.image).toEqual({ providerId: 'openai', model: 'gpt-image-2' });
  });
});
