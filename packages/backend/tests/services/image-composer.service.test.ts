import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { ImageComposerService } from '../../src/services/image-composer.service.js';

describe('blendEdges', () => {
  const composer = new ImageComposerService();

  it('returns the original image when there are no neighbors', async () => {
    const redTile = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const result = await composer.blendEdges({
      generatedImage: redTile,
      newTile: { x: 0, y: 0, width: 100, height: 100 },
      neighbors: [],
    });

    const { data } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    // Center pixel should be pure red
    const idx = (50 * 100 + 50) * 4;
    expect(data[idx]).toBe(255);     // R
    expect(data[idx + 1]).toBe(0);   // G
    expect(data[idx + 2]).toBe(0);   // B
    expect(data[idx + 3]).toBe(255); // A
  });
});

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
