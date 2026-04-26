import type { PrismaClient } from '../generated/prisma/client.js';
import { AIService } from './service.js';
import { registry } from './registry.js';
import { decrypt } from './crypto.js';
import { ProvidersNotConfiguredError } from './types.js';

const CACHE_TTL_MS = 60_000;

export class AiFactory {
  private cache: { promise: Promise<AIService>; expiresAt: number } | null = null;

  constructor(private readonly prisma: PrismaClient) {}

  invalidate(): void {
    this.cache = null;
  }

  create(): Promise<AIService> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.promise;
    }

    const promise = this.build();
    this.cache = { promise, expiresAt: Date.now() + CACHE_TTL_MS };

    // If build fails, evict the rejected promise so the next caller retries.
    promise.catch(() => {
      if (this.cache?.promise === promise) this.cache = null;
    });

    return promise;
  }

  private async build(): Promise<AIService> {
    const settings = await this.prisma.aiSettings.findUnique({ where: { id: 1 } });
    if (!settings) {
      throw new ProvidersNotConfiguredError(['text', 'image']);
    }

    const missing: string[] = [];
    if (!settings.textProviderId || !settings.textModel) missing.push('text');
    if (!settings.imageProviderId || !settings.imageModel) missing.push('image');
    if (missing.length > 0) throw new ProvidersNotConfiguredError(missing);

    const textProviderId = settings.textProviderId!;
    const imageProviderId = settings.imageProviderId!;

    const credentialRows = await this.prisma.aiProviderCredential.findMany({
      where: { providerId: { in: [textProviderId, imageProviderId] } },
    });
    const credentials = new Map(credentialRows.map((r) => [r.providerId, r]));

    for (const id of [textProviderId, imageProviderId]) {
      if (!credentials.has(id)) missing.push(`credential:${id}`);
    }
    if (missing.length > 0) throw new ProvidersNotConfiguredError(missing);

    const textModule = registry.get(textProviderId);
    const imageModule = registry.get(imageProviderId);
    if (!textModule) throw new Error(`Unknown provider: ${textProviderId}`);
    if (!imageModule) throw new Error(`Unknown provider: ${imageProviderId}`);

    const textCred = credentials.get(textProviderId)!;
    const imageCred = credentials.get(imageProviderId)!;

    const textApiKey = decrypt(textCred.apiKeyCiphertext, textCred.apiKeyIv, textCred.apiKeyAuthTag);
    const imageApiKey = decrypt(
      imageCred.apiKeyCiphertext,
      imageCred.apiKeyIv,
      imageCred.apiKeyAuthTag,
    );

    const textProvider = textModule.createTextProvider({
      apiKey: textApiKey,
      model: settings.textModel!,
    });
    const imageProvider = imageModule.createImageProvider({
      apiKey: imageApiKey,
      model: settings.imageModel!,
    });

    return new AIService(textProvider, imageProvider);
  }
}
