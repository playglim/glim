import Fastify from 'fastify';
import cors from '@fastify/cors';
import { PrismaClient } from './generated/prisma/client.js';
import { config } from './config.js';
import { levelRoutes } from './routes/levels.js';
import { tileRoutes } from './routes/tiles.js';
import { collisionRoutes } from './routes/collisions.js';
import { layerRoutes } from './routes/layers.js';
import { StorageService } from './services/storage.service.js';
import { AiFactory } from './ai/factory.js';
import { ImageComposerService } from './services/image-composer.service.js';
import { GlimBundleService } from './services/glim-bundle.service.js';
import { Server as ColyseusServer } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { GameRoom } from './multiplayer/game-room.js';
import { generateRoutes } from './routes/generate.js';
import { settingsRoutes } from './routes/settings.js';
import { devRoutes } from './routes/dev.js';

const prisma = new PrismaClient();
const app = Fastify({ logger: true });

await app.register(cors, { origin: true });

// Make prisma available to routes
app.decorate('prisma', prisma);

const storage = new StorageService(config.minio);
await storage.ensureBucket();
app.decorate('storage', storage);

const aiFactory = new AiFactory(prisma);
app.decorate('aiFactory', aiFactory);

const imageComposer = new ImageComposerService();
app.decorate('imageComposer', imageComposer);

const glimBundle = new GlimBundleService(storage);
app.decorate('glimBundle', glimBundle);

await app.register(levelRoutes);
await app.register(tileRoutes);
await app.register(collisionRoutes);
await app.register(layerRoutes);
await app.register(generateRoutes);
await app.register(settingsRoutes);
await app.register(devRoutes); // self-guarded: no-op unless DEV_ROUTES=1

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

const gameServer = new ColyseusServer({
  transport: new WebSocketTransport({ server: app.server }),
});
gameServer.define('game', GameRoom);
console.log(`Multiplayer rooms attached to ${config.port} (Colyseus)`);

export { app, prisma };
