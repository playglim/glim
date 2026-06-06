import { z } from 'zod';

export const LEVEL_FILE_VERSION = 2 as const;

const layerFileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int(),
  opacity: z.number().min(0).max(1),
  parallax: z.number().min(0),
});

const tileFileSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  layerId: z.string().min(1),
  imageRef: z.string().min(1),
  prompt: z.string(),
  zIndex: z.number().int(),
});

const collisionShapeFileSchema = z.object({
  type: z.enum(['WALL', 'HAZARD', 'WATER', 'EXIT']),
  layerId: z.string().min(1),
  vertices: z.array(z.tuple([z.number(), z.number()])).min(3),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const levelFileSchema = z.object({
  version: z.literal(LEVEL_FILE_VERSION),
  name: z.string().min(1),
  author: z.string(),
  stylePrompt: z.string(),
  themePrompt: z.string(),
  layers: z.array(layerFileSchema).min(1),
  spawn: z.object({ x: z.number(), y: z.number(), layerId: z.string().min(1) }),
  tiles: z.array(tileFileSchema),
  collisionShapes: z.array(collisionShapeFileSchema),
});

export type LevelFile = z.infer<typeof levelFileSchema>;
export type LayerFile = z.infer<typeof layerFileSchema>;
export type TileFile = z.infer<typeof tileFileSchema>;
export type CollisionShapeFile = z.infer<typeof collisionShapeFileSchema>;
