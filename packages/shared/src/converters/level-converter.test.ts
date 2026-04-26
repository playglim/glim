import { describe, it, expect } from 'vitest';
import { levelToFile, fileToLevel } from './level-converter.js';
import { LEVEL_FILE_VERSION } from '../types/level-file.js';

const makeLevel = () => ({
  level: {
    id: 'l1',
    name: 'First Embers',
    authorName: 'alice',
    stylePrompt: 'neon synthwave',
    themePrompt: 'abandoned city',
    spawnX: 100,
    spawnY: 500,
    publishedAt: null,
    createdAt: new Date('2026-04-01'),
    updatedAt: new Date('2026-04-02'),
  },
  tiles: [
    {
      id: 't1', levelId: 'l1', x: 0, y: 0, width: 512, height: 512,
      imageKey: 'minio-key-abc', prompt: 'first tile', layer: 'GAME' as const, zIndex: 0,
      createdAt: new Date('2026-04-01'),
    },
    {
      id: 't2', levelId: 'l1', x: 512, y: 0, width: 512, height: 512,
      imageKey: 'minio-key-def', prompt: 'second tile', layer: 'BACKGROUND' as const, zIndex: 1,
      createdAt: new Date('2026-04-01'),
    },
  ],
  collisionShapes: [
    { id: 'c1', levelId: 'l1', type: 'WALL' as const,
      vertices: [[0, 0], [100, 0], [100, 100]] as [number, number][],
      metadata: {} },
    { id: 'c2', levelId: 'l1', type: 'EXIT' as const,
      vertices: [[200, 200], [300, 200], [300, 300]] as [number, number][],
      metadata: { winsLevel: true } },
  ],
});

describe('levelToFile', () => {
  it('produces a versioned file with deterministic asset refs', () => {
    const { file, assetMap } = levelToFile(makeLevel());
    expect(file.version).toBe(LEVEL_FILE_VERSION);
    expect(file.name).toBe('First Embers');
    expect(file.author).toBe('alice');
    expect(file.spawn).toEqual({ x: 100, y: 500 });
    expect(file.tiles).toHaveLength(2);
    expect(file.tiles[0].imageRef).toBe('assets/tile-001.webp');
    expect(file.tiles[1].imageRef).toBe('assets/tile-002.webp');
    expect(file.collisionShapes).toHaveLength(2);
    expect(file.collisionShapes[1].type).toBe('EXIT');
    expect(assetMap.get('assets/tile-001.webp')).toBe('minio-key-abc');
    expect(assetMap.get('assets/tile-002.webp')).toBe('minio-key-def');
  });

  it('respects custom asset extension', () => {
    const { file } = levelToFile(makeLevel(), 'png');
    expect(file.tiles[0].imageRef).toBe('assets/tile-001.png');
  });
});

describe('fileToLevel', () => {
  it('round-trips through file format with a resolver', () => {
    const { file, assetMap } = levelToFile(makeLevel());
    const resolved = fileToLevel(file, (ref) => `new-key-${assetMap.get(ref)}`);

    expect(resolved.level.name).toBe('First Embers');
    expect(resolved.level.authorName).toBe('alice');
    expect(resolved.level.spawnX).toBe(100);
    expect(resolved.level.spawnY).toBe(500);
    expect(resolved.tiles).toHaveLength(2);
    expect(resolved.tiles[0].imageKey).toBe('new-key-minio-key-abc');
    expect(resolved.tiles[0].layer).toBe('GAME');
    expect(resolved.collisionShapes).toHaveLength(2);
    expect(resolved.collisionShapes[1].type).toBe('EXIT');
    expect(resolved.collisionShapes[1].metadata).toEqual({ winsLevel: true });
  });

  it('uses imageRef as imageKey when no resolver is given', () => {
    const { file } = levelToFile(makeLevel());
    const resolved = fileToLevel(file);
    expect(resolved.tiles[0].imageKey).toBe('assets/tile-001.webp');
  });
});
