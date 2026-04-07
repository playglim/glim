import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { ImageComposerService } from '../../src/services/image-composer.service.js';

describe('ImageComposerService', () => {
  const composer = new ImageComposerService();

  it('composes a sketch-only image at the requested dimensions', async () => {
    const sketch = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 128 } },
    }).png().toBuffer();

    const result = await composer.compose({
      width: 256, height: 144,
      sketchImage: sketch,
      overlappingTiles: [],
    });

    const metadata = await sharp(result).metadata();
    expect(metadata.width).toBe(256);
    expect(metadata.height).toBe(144);
  });

  it('composites overlapping tile fragments onto the image', async () => {
    const tileImage = await sharp({
      create: { width: 256, height: 144, channels: 4, background: { r: 0, g: 255, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const result = await composer.compose({
      width: 256, height: 144,
      overlappingTiles: [{
        image: tileImage,
        sourceRegion: { x: 200, y: 0, width: 56, height: 144 },
        destOffset: { x: 0, y: 0 },
      }],
    });

    const metadata = await sharp(result).metadata();
    expect(metadata.width).toBe(256);
    expect(metadata.height).toBe(144);
  });
});
