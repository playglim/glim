import type { PrismaClient } from './generated/prisma/client.js';
import type { StorageService } from './services/storage.service.js';
import type { AIService } from './services/ai.service.js';
import type { ImageComposerService } from './services/image-composer.service.js';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
    storage: StorageService;
    ai: AIService;
    imageComposer: ImageComposerService;
  }
}
