import { describe, it, expect, afterEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { mkdtemp, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { PROMPT_PRESETS } from '@playglim/shared';
import type { AiFactory } from '../../src/ai/factory.js';
import { ProvidersNotConfiguredError } from '../../src/ai/types.js';

process.env.SETTINGS_ENCRYPTION_KEY ??= Buffer.alloc(32, 9).toString('base64');

function fakePng(): Promise<Buffer> {
  return sharp({
    create: { width: 32, height: 18, channels: 3, background: { r: 10, g: 20, b: 30 } },
  })
    .png()
    .toBuffer();
}

function fakeAiFactory(overrides: Record<string, unknown> = {}): AiFactory {
  const fakeAi = {
    processPrompt: async () => 'processed prompt',
    buildFinalPrompt: ({ prompt }: { prompt: string }) => prompt,
    generateImage: async () => fakePng(),
    ...overrides,
  };
  return { create: async () => fakeAi, invalidate: () => {} } as unknown as AiFactory;
}

async function buildApp(opts: {
  devRoutesFlag: string | undefined;
  aiFactory: AiFactory;
  previewsDir: string;
}): Promise<FastifyInstance> {
  if (opts.devRoutesFlag === undefined) {
    delete process.env.DEV_ROUTES;
  } else {
    process.env.DEV_ROUTES = opts.devRoutesFlag;
  }
  const { devRoutes } = await import('../../src/routes/dev.js');
  const app = Fastify();
  app.decorate('aiFactory', opts.aiFactory);
  await app.register(devRoutes, { previewsDir: opts.previewsDir });
  await app.ready();
  return app;
}

describe('dev routes', () => {
  let app: FastifyInstance | null = null;

  afterEach(async () => {
    if (app) await app.close();
    app = null;
    delete process.env.DEV_ROUTES;
  });

  it('preset ids are unique', () => {
    const ids = PROMPT_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('returns 404 when DEV_ROUTES is not set', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    app = await buildApp({ devRoutesFlag: undefined, aiFactory: fakeAiFactory(), previewsDir: dir });
    const res = await app.inject({ method: 'POST', url: '/api/dev/preset-previews' });
    expect(res.statusCode).toBe(404);
  });

  it('bulk generates a 768x432 webp per preset', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    app = await buildApp({ devRoutesFlag: '1', aiFactory: fakeAiFactory(), previewsDir: dir });
    const res = await app.inject({ method: 'POST', url: '/api/dev/preset-previews' });
    expect(res.statusCode).toBe(200);
    const { results } = res.json() as { results: Array<{ id: string; status: string }> };
    expect(results).toHaveLength(PROMPT_PRESETS.length);
    expect(results.every((r) => r.status === 'ok')).toBe(true);

    const files = await readdir(dir);
    expect(files.sort()).toEqual(PROMPT_PRESETS.map((p) => `${p.id}.webp`).sort());

    const meta = await sharp(path.join(dir, `${PROMPT_PRESETS[0].id}.webp`)).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(768);
    expect(meta.height).toBe(432);
  });

  it('a single preset failure does not stop the bulk run', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    let calls = 0;
    const failingFirst = fakeAiFactory({
      generateImage: async () => {
        calls += 1;
        if (calls === 1) throw new Error('provider exploded');
        return fakePng();
      },
    });
    app = await buildApp({ devRoutesFlag: '1', aiFactory: failingFirst, previewsDir: dir });
    const res = await app.inject({ method: 'POST', url: '/api/dev/preset-previews' });
    expect(res.statusCode).toBe(200);
    const { results } = res.json() as {
      results: Array<{ id: string; status: string; message?: string }>;
    };
    expect(results[0].status).toBe('error');
    expect(results[0].message).toContain('provider exploded');
    expect(results.slice(1).every((r) => r.status === 'ok')).toBe(true);
  });

  it('generates a single preset by id', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    app = await buildApp({ devRoutesFlag: '1', aiFactory: fakeAiFactory(), previewsDir: dir });
    const preset = PROMPT_PRESETS[0];
    const res = await app.inject({ method: 'POST', url: `/api/dev/preset-previews/${preset.id}` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ results: [{ id: preset.id, status: 'ok' }] });
    const files = await readdir(dir);
    expect(files).toEqual([`${preset.id}.webp`]);
  });

  it('returns 404 for an unknown preset id', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    app = await buildApp({ devRoutesFlag: '1', aiFactory: fakeAiFactory(), previewsDir: dir });
    const res = await app.inject({ method: 'POST', url: '/api/dev/preset-previews/no-such-preset' });
    expect(res.statusCode).toBe(404);
  });

  it('reports a structured error when single preset generation fails', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    const failing = fakeAiFactory({
      generateImage: async () => {
        throw new Error('provider exploded');
      },
    });
    app = await buildApp({ devRoutesFlag: '1', aiFactory: failing, previewsDir: dir });
    const preset = PROMPT_PRESETS[0];
    const res = await app.inject({ method: 'POST', url: `/api/dev/preset-previews/${preset.id}` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      results: [{ id: preset.id, status: 'error', message: 'provider exploded' }],
    });
  });

  it('returns 409 when providers are not configured', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    const factory = {
      create: async () => {
        throw new ProvidersNotConfiguredError(['text', 'image']);
      },
      invalidate: () => {},
    } as unknown as AiFactory;
    app = await buildApp({ devRoutesFlag: '1', aiFactory: factory, previewsDir: dir });
    const res = await app.inject({ method: 'POST', url: '/api/dev/preset-previews' });
    expect(res.statusCode).toBe(409);
    const body = res.json();
    expect(body.error).toBe('ProvidersNotConfigured');
    expect(body.missing).toEqual(['text', 'image']);
  });
});
