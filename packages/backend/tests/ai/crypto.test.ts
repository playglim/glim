import { describe, it, expect, beforeAll } from 'vitest';

describe('crypto', () => {
  let encrypt: typeof import('../../src/ai/crypto.js').encrypt;
  let decrypt: typeof import('../../src/ai/crypto.js').decrypt;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    ({ encrypt, decrypt } = await import('../../src/ai/crypto.js'));
  });

  it('round-trips plaintext', () => {
    const { ciphertext, iv, authTag } = encrypt('sk-test-123');
    expect(decrypt(ciphertext, iv, authTag)).toBe('sk-test-123');
  });

  it('uses a fresh IV each time', () => {
    const a = encrypt('same');
    const b = encrypt('same');
    expect(Buffer.from(a.iv).equals(Buffer.from(b.iv))).toBe(false);
  });

  it('throws when ciphertext is tampered', () => {
    const { ciphertext, iv, authTag } = encrypt('secret');
    ciphertext[0] ^= 0xff;
    expect(() => decrypt(ciphertext, iv, authTag)).toThrow();
  });

  it('throws when auth tag is tampered', () => {
    const { ciphertext, iv, authTag } = encrypt('secret');
    authTag[0] ^= 0xff;
    expect(() => decrypt(ciphertext, iv, authTag)).toThrow();
  });
});
