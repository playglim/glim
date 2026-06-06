import { LEVEL_FILE_VERSION, type LevelFile } from '../types/level-file.js';
import type { Level } from '../types/level.js';
import type { Layer } from '../types/layer.js';
import type { Tile } from '../types/tile.js';
import type { CollisionShape } from '../types/collision-shape.js';

interface LevelWithRelations {
  level: Level;
  layers: Layer[];
  tiles: Tile[];
  collisionShapes: CollisionShape[];
}

export function levelToFile(
  data: LevelWithRelations,
  assetExtension = 'webp',
): { file: LevelFile; assetMap: Map<string, string> } {
  if (!data.level.spawnLayerId) {
    throw new Error('Level has no spawn layer; cannot export');
  }

  const assetMap = new Map<string, string>();
  const tiles = data.tiles.map((tile, index) => {
    const ref = `assets/tile-${String(index + 1).padStart(3, '0')}.${assetExtension}`;
    assetMap.set(ref, tile.imageKey);
    return {
      x: tile.x,
      y: tile.y,
      width: tile.width,
      height: tile.height,
      layerId: tile.layerId,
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
    layers: [...data.layers]
      .sort((a, b) => a.order - b.order)
      .map((l) => ({ id: l.id, name: l.name, order: l.order, opacity: l.opacity, parallax: l.parallax })),
    spawn: { x: data.level.spawnX, y: data.level.spawnY, layerId: data.level.spawnLayerId },
    tiles,
    collisionShapes: data.collisionShapes.map((cs) => ({
      type: cs.type,
      layerId: cs.layerId,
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
    spawnLayerId: string; // file-local layer id; importers must remap
  };
  // layer ids are file-local; importers must remap them to fresh ids
  layers: Array<{ id: string; name: string; order: number; opacity: number; parallax: number }>;
  tiles: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    imageKey: string;
    prompt: string;
    layerId: string; // file-local layer id
    zIndex: number;
  }>;
  collisionShapes: Array<{
    type: 'WALL' | 'HAZARD' | 'WATER' | 'EXIT';
    layerId: string; // file-local layer id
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
      spawnLayerId: file.spawn.layerId,
    },
    layers: file.layers.map((l) => ({
      id: l.id, name: l.name, order: l.order, opacity: l.opacity, parallax: l.parallax,
    })),
    tiles: file.tiles.map((t) => ({
      x: t.x,
      y: t.y,
      width: t.width,
      height: t.height,
      imageKey: imageKeyResolver(t.imageRef),
      prompt: t.prompt,
      layerId: t.layerId,
      zIndex: t.zIndex,
    })),
    collisionShapes: file.collisionShapes.map((cs) => ({
      type: cs.type,
      layerId: cs.layerId,
      vertices: cs.vertices,
      metadata: cs.metadata ?? {},
    })),
  };
}
