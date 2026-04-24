import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { PrismaClient } from '../../src/generated/prisma/client.js';

describe('AiFactory', () => {
  let prisma: PrismaClient;
  let AiFactory: typeof import('../../src/ai/factory.js').AiFactory;
  let ProvidersNotConfiguredError: typeof import('../../src/ai/types.js').ProvidersNotConfiguredError;
  let encrypt: typeof import('../../src/ai/crypto.js').encrypt;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    prisma = new PrismaClient();
    ({ AiFactory } = await import('../../src/ai/factory.js'));
    ({ ProvidersNotConfiguredError } = await import('../../src/ai/types.js'));
    ({ encrypt } = await import('../../src/ai/crypto.js'));
  });

  beforeEach(async () => {
    await prisma.aiProviderCredential.deleteMany();
    await prisma.aiSettings.deleteMany();
  });

  it('throws ProvidersNotConfigured when no settings row exists', async () => {
    const factory = new AiFactory(prisma);
    await expect(factory.create()).rejects.toBeInstanceOf(ProvidersNotConfiguredError);
  });

  it('throws when active text provider has no credential', async () => {
    await prisma.aiSettings.create({
      data: {
        id: 1,
        textProviderId: 'gemini',
        textModel: 'gemini-2.5-flash',
        imageProviderId: 'gemini',
        imageModel: 'gemini-3.1-flash-image-preview',
      },
    });
    const factory = new AiFactory(prisma);
    await expect(factory.create()).rejects.toBeInstanceOf(ProvidersNotConfiguredError);
  });

  it('builds an AIService when everything is configured', async () => {
    const blob = encrypt('fake-gemini-key');
    await prisma.aiProviderCredential.create({
      data: {
        providerId: 'gemini',
        apiKeyCiphertext: blob.ciphertext,
        apiKeyIv: blob.iv,
        apiKeyAuthTag: blob.authTag,
      },
    });
    await prisma.aiSettings.create({
      data: {
        id: 1,
        textProviderId: 'gemini',
        textModel: 'gemini-2.5-flash',
        imageProviderId: 'gemini',
        imageModel: 'gemini-3.1-flash-image-preview',
      },
    });

    const factory = new AiFactory(prisma);
    const service = await factory.create();
    expect(service).toBeDefined();
    expect(typeof service.processPrompt).toBe('function');
    expect(typeof service.generateImage).toBe('function');
  });

  it('caches the service and reuses it on second call', async () => {
    const blob = encrypt('fake-gemini-key');
    await prisma.aiProviderCredential.create({
      data: {
        providerId: 'gemini',
        apiKeyCiphertext: blob.ciphertext,
        apiKeyIv: blob.iv,
        apiKeyAuthTag: blob.authTag,
      },
    });
    await prisma.aiSettings.create({
      data: {
        id: 1,
        textProviderId: 'gemini',
        textModel: 'gemini-2.5-flash',
        imageProviderId: 'gemini',
        imageModel: 'gemini-3.1-flash-image-preview',
      },
    });

    const factory = new AiFactory(prisma);
    const a = await factory.create();
    const b = await factory.create();
    expect(a).toBe(b);

    factory.invalidate();
    const c = await factory.create();
    expect(c).not.toBe(a);
  });
});
