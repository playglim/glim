import type { PrismaClient } from './generated/prisma/client.js';
import type { StorageService } from './services/storage.service.js';
import type { AiFactory } from './ai/factory.js';
import type { ImageComposerService } from './services/image-composer.service.js';
import type { GlimBundleService } from './services/glim-bundle.service.js';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
    storage: StorageService;
    aiFactory: AiFactory;
    imageComposer: ImageComposerService;
    glimBundle: GlimBundleService;
  }
}
