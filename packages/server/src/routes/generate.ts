import type { FastifyInstance } from 'fastify';
import type { OutputSizeKey, SceneMode } from '@playglim/shared';
import { ProvidersNotConfiguredError } from '../ai/types.js';

export async function generateRoutes(app: FastifyInstance) {
  const prisma = app.prisma;
  const composer = app.imageComposer;
  const storage = app.storage;

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ProvidersNotConfiguredError) {
      return reply.status(400).send({ error: 'ProvidersNotConfigured', missing: err.missing });
    }
    reply.send(err);
  });

  app.post('/api/generate/prompt', {
    schema: {
      body: {
        type: 'object',
        required: ['userDescription', 'stylePrompt', 'themePrompt', 'sceneMode'],
        properties: {
          userDescription: { type: 'string' },
          colorMap: { type: 'object' },
          stylePrompt: { type: 'string' },
          themePrompt: { type: 'string' },
          sceneMode: { type: 'string', enum: ['playable', 'decoration'] },
        },
      },
    },
  }, async (request) => {
    const { userDescription, colorMap, stylePrompt, themePrompt, sceneMode } = request.body as {
      userDescription: string; colorMap: Record<string, string>;
      stylePrompt: string; themePrompt: string; sceneMode: SceneMode;
    };
    const ai = await app.aiFactory.create();
    const processedPrompt = await ai.processPrompt({ userDescription, colorMap: colorMap ?? {}, stylePrompt, themePrompt, sceneMode });
    return { processedPrompt };
  });

  // Final prompt preview — returns the exact prompt that would be sent to AI
  app.post('/api/generate/final-prompt', {
    schema: {
      body: {
        type: 'object',
        required: ['levelId', 'x', 'y', 'width', 'height', 'prompt'],
        properties: {
          levelId: { type: 'string' },
          x: { type: 'number' }, y: { type: 'number' },
          width: { type: 'number' }, height: { type: 'number' },
          prompt: { type: 'string' },
          outputSize: { type: 'string' },
        },
      },
    },
  }, async (request) => {
    const { levelId, x, y, width, height, prompt, outputSize } = request.body as {
      levelId: string; x: number; y: number; width: number; height: number;
      prompt: string; outputSize: string;
    };

    const overlappingTiles = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "Tile"
      WHERE "levelId" = ${levelId}
        AND x < ${x + width} AND x + width > ${x}
        AND y < ${y + height} AND y + height > ${y}
    `;

    let finalPrompt = prompt;
    if (overlappingTiles.length > 0) {
      finalPrompt += '\n\nThe input image shows existing artwork. Generate new content that seamlessly continues the existing scene. Match the exact same art style, color palette, lighting direction, and level of detail.';
    }

    const ai = await app.aiFactory.create();
    const fullPrompt = ai.buildFinalPrompt({
      prompt: finalPrompt,
    });

    return {
      finalPrompt: fullPrompt,
      overlappingTiles: overlappingTiles.length,
      outputSize,
    };
  });

  // Preview endpoint — returns the composed input image (what AI would see)
  app.post('/api/generate/preview', {
    schema: {
      body: {
        type: 'object',
        required: ['levelId', 'x', 'y', 'width', 'height'],
        properties: {
          levelId: { type: 'string' },
          x: { type: 'number' }, y: { type: 'number' },
          width: { type: 'number' }, height: { type: 'number' },
          sketchImage: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    const { levelId, x, y, width, height, sketchImage } = request.body as {
      levelId: string; x: number; y: number; width: number; height: number;
      sketchImage?: string;
    };

    const overlappingTiles = await prisma.$queryRaw<Array<{
      id: string; x: number; y: number; width: number; height: number; imageKey: string;
    }>>`
      SELECT id, x, y, width, height, "imageKey"
      FROM "Tile"
      WHERE "levelId" = ${levelId}
        AND x < ${x + width} AND x + width > ${x}
        AND y < ${y + height} AND y + height > ${y}
    `;

    const tileFragments = [];
    for (const tile of overlappingTiles) {
      const tileImage = await storage.download(tile.imageKey);
      const intX1 = Math.max(tile.x, x);
      const intY1 = Math.max(tile.y, y);
      const intX2 = Math.min(tile.x + tile.width, x + width);
      const intY2 = Math.min(tile.y + tile.height, y + height);
      tileFragments.push({
        image: tileImage,
        tileWidth: Math.round(tile.width),
        tileHeight: Math.round(tile.height),
        sourceRegion: {
          x: Math.round(intX1 - tile.x), y: Math.round(intY1 - tile.y),
          width: Math.round(intX2 - intX1), height: Math.round(intY2 - intY1),
        },
        destOffset: { x: Math.round(intX1 - x), y: Math.round(intY1 - y) },
      });
    }

    const { image: inputImage } = await composer.compose({
      width, height,
      sketchImage: sketchImage ? Buffer.from(sketchImage, 'base64') : undefined,
      overlappingTiles: tileFragments,
    });

    return reply.type('image/png').send(inputImage);
  });

  app.post('/api/generate/image', {
    schema: {
      body: {
        type: 'object',
        required: ['levelId', 'x', 'y', 'width', 'height', 'prompt', 'layerId'],
        properties: {
          levelId: { type: 'string' },
          x: { type: 'number' }, y: { type: 'number' },
          width: { type: 'number' }, height: { type: 'number' },
          prompt: { type: 'string' },
          sketchImage: { type: 'string' },
          outputSize: { type: 'string' },
          layerId: { type: 'string', minLength: 1 },
        },
      },
    },
  }, async (request, reply) => {
    const { levelId, x, y, width, height, prompt, sketchImage, outputSize, layerId } = request.body as {
      levelId: string; x: number; y: number; width: number; height: number;
      prompt: string; sketchImage?: string; outputSize: string;
      layerId: string;
    };

    const targetLayer = await prisma.layer.findUnique({ where: { id: layerId }, select: { levelId: true } });
    if (!targetLayer || targetLayer.levelId !== levelId) {
      return reply.code(400).send({ error: 'layerId does not belong to this level' });
    }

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
    const rawTileImages = new Map<string, Buffer>();

    for (const tile of overlappingTiles) {
      const tileImage = await storage.download(tile.imageKey);
      rawTileImages.set(tile.id, tileImage);

      const intX1 = Math.max(tile.x, x);
      const intY1 = Math.max(tile.y, y);
      const intX2 = Math.min(tile.x + tile.width, x + width);
      const intY2 = Math.min(tile.y + tile.height, y + height);
      tileFragments.push({
        image: tileImage,
        tileWidth: Math.round(tile.width),
        tileHeight: Math.round(tile.height),
        sourceRegion: {
          x: Math.round(intX1 - tile.x), y: Math.round(intY1 - tile.y),
          width: Math.round(intX2 - intX1), height: Math.round(intY2 - intY1),
        },
        destOffset: { x: Math.round(intX1 - x), y: Math.round(intY1 - y) },
      });
    }

    console.log(`[generate] Found ${overlappingTiles.length} overlapping tiles, ${tileFragments.length} fragments`);

    // 3. Compose input image
    const { image: inputImage } = await composer.compose({
      width, height,
      sketchImage: sketchImage ? Buffer.from(sketchImage, 'base64') : undefined,
      overlappingTiles: tileFragments,
    });

    // 4. Get stylePrompt
    const level = await prisma.level.findUnique({
      where: { id: levelId },
    });
    const stylePrompt = level?.stylePrompt ?? '';

    // 5. Augment prompt
    let finalPrompt = prompt;
    if (overlappingTiles.length > 0) {
      finalPrompt += '\n\nThe input image shows existing artwork. Generate new content that seamlessly continues the existing scene. Match the exact same art style, color palette, lighting direction, and level of detail.';
    }

    // 6. Generate
    console.log(`[generate] Sending to AI: inputImage=${inputImage.length}b, aspectRatio=${outputSize}`);
    const ai = await app.aiFactory.create();
    const generatedImage = await ai.generateImage({
      prompt: finalPrompt, inputImage, outputSize: outputSize as OutputSizeKey,
    });

    // 6b. Blend edges with overlapping neighbors
    const blendNeighbors = overlappingTiles.map(tile => ({
      image: rawTileImages.get(tile.id)!,
      x: tile.x,
      y: tile.y,
      width: tile.width,
      height: tile.height,
    }));

    const finalImage = await composer.blendEdges({
      generatedImage,
      newTile: { x, y, width, height },
      neighbors: blendNeighbors,
    });

    // 7. Upload
    const imageKey = `tiles/${levelId}/${Date.now()}-${Math.random().toString(36).slice(2)}.png`;
    await storage.upload(imageKey, finalImage);

    // 8. Save tile
    const maxZIndex = await prisma.tile.aggregate({ where: { levelId }, _max: { zIndex: true } });
    const tile = await prisma.tile.create({
      data: {
        levelId, x, y, width, height, imageKey,
        prompt: finalPrompt,
        layerId,
        zIndex: (maxZIndex._max.zIndex ?? -1) + 1,
      },
    });

    return reply.status(201).send({ tileId: tile.id, imageUrl: `/api/tiles/${tile.id}/image` });
  });
}
