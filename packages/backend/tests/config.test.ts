import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('loadConfig', () => {
  let prev: string | undefined;

  beforeEach(() => {
    prev = process.env.SETTINGS_ENCRYPTION_KEY;
    vi.resetModules();
  });

  afterEach(() => {
    if (prev === undefined) delete process.env.SETTINGS_ENCRYPTION_KEY;
    else process.env.SETTINGS_ENCRYPTION_KEY = prev;
    vi.resetModules();
  });

  it('throws when SETTINGS_ENCRYPTION_KEY is missing', async () => {
    delete process.env.SETTINGS_ENCRYPTION_KEY;
    await expect(import('../src/config.js')).rejects.toThrow(/SETTINGS_ENCRYPTION_KEY/);
  });

  it('throws when SETTINGS_ENCRYPTION_KEY is not 32 bytes base64', async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = 'too-short';
    await expect(import('../src/config.js')).rejects.toThrow(/32 bytes/);
  });

  it('returns config when key is valid 32-byte base64', async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    const { loadConfig } = await import('../src/config.js');
    const cfg = loadConfig();
    expect(cfg.settingsEncryptionKey).toBeInstanceOf(Buffer);
    expect(cfg.settingsEncryptionKey.length).toBe(32);
  });
});
