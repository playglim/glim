import Fastify from 'fastify';
import cors from '@fastify/cors';
import { PrismaClient } from './generated/prisma/client.js';
import { config } from './config.js';
import { projectRoutes } from './routes/projects.js';
import { levelRoutes } from './routes/levels.js';
import { tileRoutes } from './routes/tiles.js';
import { collisionRoutes } from './routes/collisions.js';
import { StorageService } from './services/storage.service.js';
import { AIService } from './services/ai.service.js';
import { ImageComposerService } from './services/image-composer.service.js';
import { generateRoutes } from './routes/generate.js';

const prisma = new PrismaClient();
const app = Fastify({ logger: true });

await app.register(cors, { origin: true });

// Make prisma available to routes
app.decorate('prisma', prisma);

const storage = new StorageService(config.minio);
await storage.ensureBucket();
app.decorate('storage', storage);

const ai = new AIService({
  nanobananaApiUrl: config.nanobanana.apiUrl,
  nanobananaApiKey: config.nanobanana.apiKey,
});
app.decorate('ai', ai);

const imageComposer = new ImageComposerService();
app.decorate('imageComposer', imageComposer);

await app.register(projectRoutes);
await app.register(levelRoutes);
await app.register(tileRoutes);
await app.register(collisionRoutes);
await app.register(generateRoutes);

// Health check
app.get('/api/health', async () => ({ status: 'ok' }));

// Graceful shutdown
const shutdown = async () => {
  await app.close();
  await prisma.$disconnect();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Start
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`Server running on http://localhost:${config.port}`);

export { app, prisma };
