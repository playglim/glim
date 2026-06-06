import JSZip from 'jszip';
import { levelFileSchema, levelToFile, type LevelFile } from '@playglim/shared';
import type { Layer, Level, Tile, CollisionShape } from '@playglim/shared';
import type { StorageService } from './storage.service.js';

const MAX_BUNDLE_BYTES = 50 * 1024 * 1024;
const MAX_TILES = 500;

export class GlimBundleService {
  constructor(private readonly storage: StorageService) {}

  async export(args: {
    level: Level;
    layers: Layer[];
    tiles: Tile[];
    collisionShapes: CollisionShape[];
  }): Promise<Buffer> {
    const { file, assetMap } = levelToFile({
      level: args.level,
      layers: args.layers,
      tiles: args.tiles,
      collisionShapes: args.collisionShapes,
    });

    const zip = new JSZip();
    zip.file('level.json', JSON.stringify(file, null, 2));

    for (const [imageRef, imageKey] of assetMap.entries()) {
      const bytes = await this.storage.download(imageKey);
      zip.file(imageRef, bytes);
    }

    return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  }

  async readAndValidate(bundleBytes: Buffer): Promise<{
    file: LevelFile;
    assets: Map<string, Buffer>;
  }> {
    if (bundleBytes.byteLength > MAX_BUNDLE_BYTES) {
      throw new BundleValidationError(`Bundle exceeds ${MAX_BUNDLE_BYTES} bytes`);
    }

    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(bundleBytes);
    } catch (e) {
      throw new BundleValidationError('Bundle is not a valid ZIP archive');
    }

    const levelJsonEntry = zip.file('level.json');
    if (!levelJsonEntry) {
      throw new BundleValidationError('Bundle is missing level.json at root');
    }

    let file: LevelFile;
    try {
      const json = JSON.parse(await levelJsonEntry.async('string'));
      file = levelFileSchema.parse(json);
    } catch (e) {
      throw new BundleValidationError(`level.json is invalid: ${(e as Error).message}`);
    }

    if (file.tiles.length > MAX_TILES) {
      throw new BundleValidationError(`Bundle has ${file.tiles.length} tiles (max ${MAX_TILES})`);
    }

    const assets = new Map<string, Buffer>();
    for (const tile of file.tiles) {
      const entry = zip.file(tile.imageRef);
      if (!entry) {
        throw new BundleValidationError(`Asset missing from bundle: ${tile.imageRef}`);
      }
      const bytes = await entry.async('nodebuffer');
      assets.set(tile.imageRef, bytes);
    }

    return { file, assets };
  }

  async fetchFromUrl(url: string): Promise<Buffer> {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      throw new BundleValidationError('URL must use https://');
    }

    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) {
      throw new BundleValidationError(`HTTP ${res.status} fetching bundle`);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new BundleValidationError('Response has no body');
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BUNDLE_BYTES) {
        throw new BundleValidationError(`Bundle exceeds ${MAX_BUNDLE_BYTES} bytes`);
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  }
}

export class BundleValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BundleValidationError';
  }
}
