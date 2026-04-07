import type { FastifyInstance } from 'fastify';
import type { AIService } from '../services/ai.service.js';
import type { ImageComposerService } from '../services/image-composer.service.js';
import type { StorageService } from '../services/storage.service.js';

export async function generateRoutes(app: FastifyInstance) {
  const prisma = app.prisma;
  const ai = app.ai;
  const composer = app.imageComposer;
  const storage = app.storage;

  app.post('/api/generate/prompt', {
    schema: {
      body: {
        type: 'object',
        required: ['userDescription', 'stylePrompt'],
        properties: {
          userDescription: { type: 'string' },
          colorMap: { type: 'object' },
          stylePrompt: { type: 'string' },
        },
      },
    },
  }, async (request) => {
    const { userDescription, colorMap, stylePrompt } = request.body as {
      userDescription: string; colorMap: Record<string, string>; stylePrompt: string;
    };
    const processedPrompt = await ai.processPrompt({ userDescription, colorMap: colorMap ?? {}, stylePrompt });
    return { processedPrompt };
  });

  app.post('/api/generate/image', {
    schema: {
      body: {
        type: 'object',
        required: ['levelId', 'x', 'y', 'width', 'height', 'prompt'],
        properties: {
          levelId: { type: 'string' },
          x: { type: 'number' }, y: { type: 'number' },
          width: { type: 'number' }, height: { type: 'number' },
          prompt: { type: 'string' },
          sketchImage: { type: 'string' },
          aspectRatio: { type: 'string' },
          imageSize: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    const { levelId, x, y, width, height, prompt, sketchImage, aspectRatio, imageSize } = request.body as {
      levelId: string; x: number; y: number; width: number; height: number;
      prompt: string; sketchImage?: string; aspectRatio: string; imageSize: string;
    };

    // 1. Find overlapping tiles
    const overlappingTiles = await prisma.$queryRaw<Array<{
      id: string; x: number; y: number; width: number; height: number; imageKey: string;
    }>>`
      SELECT id, x, y, width, height, "imageKey"
      FROM "Tile"
      WHERE "levelId" = ${levelId}
        AND x < ${x + width} AND x + width > ${x}
        AND y < ${y + height} AND y + height > ${y}
    `;

    // 2. Build overlapping tile fragments
    const tileFragments = [];
    for (const tile of overlappingTiles) {
      const tileImage = await storage.download(tile.imageKey);
      const intX1 = Math.max(tile.x, x);
      const intY1 = Math.max(tile.y, y);
      const intX2 = Math.min(tile.x + tile.width, x + width);
      const intY2 = Math.min(tile.y + tile.height, y + height);
      tileFragments.push({
        image: tileImage,
        sourceRegion: {
          x: Math.round(intX1 - tile.x), y: Math.round(intY1 - tile.y),
          width: Math.round(intX2 - intX1), height: Math.round(intY2 - intY1),
        },
        destOffset: { x: Math.round(intX1 - x), y: Math.round(intY1 - y) },
      });
    }

    // 3. Compose input image
    const inputImage = await composer.compose({
      width, height,
      sketchImage: sketchImage ? Buffer.from(sketchImage, 'base64') : undefined,
      overlappingTiles: tileFragments,
    });

    // 4. Get stylePrompt
    const level = await prisma.level.findUnique({
      where: { id: levelId }, include: { project: true },
    });
    const stylePrompt = level?.project?.stylePrompt ?? '';

    // 5. Augment prompt
    let finalPrompt = prompt;
    if (overlappingTiles.length > 0) {
      finalPrompt += '\n\nIMPORTANT: Continue the existing scene seamlessly from the edges where previous artwork is visible. Match colors, lighting, and style exactly.';
    }

    // 6. Generate
    const generatedImage = await ai.generateImage({ prompt: finalPrompt, inputImage, stylePrompt, aspectRatio, imageSize });

    // 7. Upload
    const imageKey = `tiles/${levelId}/${Date.now()}-${Math.random().toString(36).slice(2)}.png`;
    await storage.upload(imageKey, generatedImage);

    // 8. Save tile
    const maxZIndex = await prisma.tile.aggregate({ where: { levelId }, _max: { zIndex: true } });
    const tile = await prisma.tile.create({
      data: { levelId, x, y, width, height, imageKey, prompt: finalPrompt, zIndex: (maxZIndex._max.zIndex ?? -1) + 1 },
    });

    return reply.status(201).send({ tileId: tile.id, imageUrl: `/api/tiles/${tile.id}/image` });
  });
}
