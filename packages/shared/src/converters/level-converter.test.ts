import { describe, it, expect } from 'vitest';
import { levelToFile, fileToLevel } from './level-converter.js';
import { levelFileSchema, LEVEL_FILE_VERSION } from '../types/level-file.js';

const level = {
  id: 'level-1', name: 'Test Level', authorName: 'tester',
  stylePrompt: 'style', themePrompt: 'theme',
  spawnX: 10, spawnY: 20, spawnLayerId: 'layer-main',
  publishedAt: null, createdAt: new Date(),
} as any;

const layers = [
  { id: 'layer-bg', levelId: 'level-1', name: 'Sky', order: 0, opacity: 0.8, parallax: 0.4 },
  { id: 'layer-main', levelId: 'level-1', name: 'Main', order: 1, opacity: 1, parallax: 1 },
];

const tiles = [
  { id: 't1', levelId: 'level-1', x: 0, y: 0, width: 100, height: 100,
    imageKey: 'minio-key-abc', prompt: 'first tile', layerId: 'layer-main', zIndex: 0, createdAt: new Date() },
  { id: 't2', levelId: 'level-1', x: 100, y: 0, width: 100, height: 100,
    imageKey: 'minio-key-def', prompt: 'second tile', layerId: 'layer-bg', zIndex: 1, createdAt: new Date() },
] as any[];

const collisionShapes = [
  { id: 'c1', levelId: 'level-1', layerId: 'layer-main', type: 'WALL' as const,
    vertices: [[0, 0], [100, 0], [100, 100]] as [number, number][], metadata: {} },
];

describe('levelToFile', () => {
  it('produces a valid v2 file with layers and layer references', () => {
    const { file, assetMap } = levelToFile({ level, layers, tiles, collisionShapes });
    expect(file.version).toBe(LEVEL_FILE_VERSION);
    expect(levelFileSchema.parse(file)).toBeTruthy();
    expect(file.layers).toEqual([
      { id: 'layer-bg', name: 'Sky', order: 0, opacity: 0.8, parallax: 0.4 },
      { id: 'layer-main', name: 'Main', order: 1, opacity: 1, parallax: 1 },
    ]);
    expect(file.spawn).toEqual({ x: 10, y: 20, layerId: 'layer-main' });
    expect(file.tiles[0].layerId).toBe('layer-main');
    expect(file.collisionShapes[0].layerId).toBe('layer-main');
    expect(assetMap.get('assets/tile-001.webp')).toBe('minio-key-abc');
  });

  it('sorts layers by order regardless of input order', () => {
    const { file } = levelToFile({ level, layers: [...layers].reverse(), tiles, collisionShapes });
    expect(file.layers.map((l) => l.order)).toEqual([0, 1]);
  });

  it('throws when the level has no spawn layer', () => {
    expect(() => levelToFile({
      level: { ...level, spawnLayerId: null }, layers, tiles, collisionShapes,
    })).toThrow(/spawn layer/i);
  });
});

describe('fileToLevel', () => {
  it('round-trips layers, tiles, collisions, and spawn layer', () => {
    const { file } = levelToFile({ level, layers, tiles, collisionShapes });
    const inputs = fileToLevel(file, (ref) => `resolved-${ref}`);
    expect(inputs.level.spawnLayerId).toBe('layer-main');
    expect(inputs.layers).toHaveLength(2);
    expect(inputs.layers[1]).toEqual({ id: 'layer-main', name: 'Main', order: 1, opacity: 1, parallax: 1 });
    expect(inputs.tiles[0].layerId).toBe('layer-main');
    expect(inputs.tiles[0].imageKey).toBe('resolved-assets/tile-001.webp');
    expect(inputs.collisionShapes[0].layerId).toBe('layer-main');
  });

  it('uses imageRef as imageKey when no resolver is given', () => {
    const { file } = levelToFile({ level, layers, tiles, collisionShapes });
    const inputs = fileToLevel(file);
    expect(inputs.tiles[0].imageKey).toBe('assets/tile-001.webp');
  });
});

describe('levelFileSchema', () => {
  it('rejects version 1 files', () => {
    expect(() => levelFileSchema.parse({ version: 1, name: 'x' })).toThrow();
  });
});
