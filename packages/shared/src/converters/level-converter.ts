import { LEVEL_FILE_VERSION, type LevelFile } from '../types/level-file.js';
import type { Level } from '../types/level.js';
import type { Tile } from '../types/tile.js';
import type { CollisionShape } from '../types/collision-shape.js';

interface LevelWithRelations {
  level: Level;
  tiles: Tile[];
  collisionShapes: CollisionShape[];
}

export function levelToFile(
  data: LevelWithRelations,
  assetExtension = 'webp',
): { file: LevelFile; assetMap: Map<string, string> } {
  const assetMap = new Map<string, string>();
  const tiles = data.tiles.map((tile, index) => {
    const ref = `assets/tile-${String(index + 1).padStart(3, '0')}.${assetExtension}`;
    assetMap.set(ref, tile.imageKey);
    return {
      x: tile.x,
      y: tile.y,
      width: tile.width,
      height: tile.height,
      layer: tile.layer,
      imageRef: ref,
      prompt: tile.prompt,
      zIndex: tile.zIndex,
    };
  });

  const file: LevelFile = {
    version: LEVEL_FILE_VERSION,
    name: data.level.name,
    author: data.level.authorName,
    stylePrompt: data.level.stylePrompt,
    themePrompt: data.level.themePrompt,
    spawn: { x: data.level.spawnX, y: data.level.spawnY },
    tiles,
    collisionShapes: data.collisionShapes.map((cs) => ({
      type: cs.type,
      vertices: cs.vertices as [number, number][],
      metadata: cs.metadata as Record<string, unknown>,
    })),
  };

  return { file, assetMap };
}

export interface LevelInputs {
  level: {
    name: string;
    authorName: string;
    stylePrompt: string;
    themePrompt: string;
    spawnX: number;
    spawnY: number;
  };
  tiles: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    imageKey: string;
    prompt: string;
    layer: 'BACKGROUND' | 'GAME' | 'FOREGROUND';
    zIndex: number;
  }>;
  collisionShapes: Array<{
    type: 'WALL' | 'HAZARD' | 'WATER' | 'EXIT';
    vertices: [number, number][];
    metadata: Record<string, unknown>;
  }>;
}

export function fileToLevel(
  file: LevelFile,
  imageKeyResolver: (imageRef: string) => string = (ref) => ref,
): LevelInputs {
  return {
    level: {
      name: file.name,
      authorName: file.author,
      stylePrompt: file.stylePrompt,
      themePrompt: file.themePrompt,
      spawnX: file.spawn.x,
      spawnY: file.spawn.y,
    },
    tiles: file.tiles.map((t) => ({
      x: t.x,
      y: t.y,
      width: t.width,
      height: t.height,
      imageKey: imageKeyResolver(t.imageRef),
      prompt: t.prompt,
      layer: t.layer,
      zIndex: t.zIndex,
    })),
    collisionShapes: file.collisionShapes.map((cs) => ({
      type: cs.type,
      vertices: cs.vertices,
      metadata: cs.metadata ?? {},
    })),
  };
}
