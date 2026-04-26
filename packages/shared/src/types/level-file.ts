import { z } from 'zod';

export const LEVEL_FILE_VERSION = 1 as const;

const tileFileSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  layer: z.enum(['BACKGROUND', 'GAME', 'FOREGROUND']),
  imageRef: z.string().min(1),
  prompt: z.string(),
  zIndex: z.number().int(),
});

const collisionShapeFileSchema = z.object({
  type: z.enum(['WALL', 'HAZARD', 'WATER', 'EXIT']),
  vertices: z.array(z.tuple([z.number(), z.number()])).min(3),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const levelFileSchema = z.object({
  version: z.literal(LEVEL_FILE_VERSION),
  name: z.string().min(1),
  author: z.string(),
  stylePrompt: z.string(),
  themePrompt: z.string(),
  spawn: z.object({ x: z.number(), y: z.number() }),
  tiles: z.array(tileFileSchema),
  collisionShapes: z.array(collisionShapeFileSchema),
});

export type LevelFile = z.infer<typeof levelFileSchema>;
export type TileFile = z.infer<typeof tileFileSchema>;
export type CollisionShapeFile = z.infer<typeof collisionShapeFileSchema>;
