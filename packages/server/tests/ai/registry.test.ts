import { describe, it, expect, beforeAll } from 'vitest';
import type { OutputSizeKey } from '@playglim/shared';
import { OUTPUT_SIZES } from '@playglim/shared';

describe('registry', () => {
  let registry: typeof import('../../src/ai/registry.js').registry;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    ({ registry } = await import('../../src/ai/registry.js'));
  });

  it('includes gemini and openai', () => {
    expect(registry.all().map((p) => p.id).sort()).toEqual(['gemini', 'openai']);
  });

  it('each provider declares at least one model per supported kind', () => {
    for (const p of registry.all()) {
      for (const kind of p.kinds) {
        const hasModel = p.models.some((m) => m.kind === kind);
        expect(hasModel, `${p.id} missing ${kind} model`).toBe(true);
      }
    }
  });

  it('image providers only declare supported sizes from shared OUTPUT_SIZES', () => {
    const validKeys = new Set<OutputSizeKey>(Object.keys(OUTPUT_SIZES) as OutputSizeKey[]);
    for (const p of registry.all()) {
      if (!p.kinds.includes('image')) continue;
      for (const key of p.supportedOutputSizes) {
        expect(validKeys.has(key), `${p.id}: ${key} is not a valid OutputSizeKey`).toBe(true);
      }
    }
  });

  it('get() returns the provider, unknown id returns undefined', () => {
    expect(registry.get('gemini')?.label).toBe('Google Gemini');
    expect(registry.get('nope')).toBeUndefined();
  });

  it('each image provider has at least one image model with isDefault=true', () => {
    for (const p of registry.all()) {
      if (!p.kinds.includes('image')) continue;
      const defaults = p.models.filter((m) => m.kind === 'image' && m.isDefault);
      expect(defaults.length, `${p.id} missing default image model`).toBeGreaterThanOrEqual(1);
    }
  });
});
