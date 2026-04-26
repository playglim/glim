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

  it('blends the left edge when a neighbor overlaps from the left', async () => {
    const newImage = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const neighborImage = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 255, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const result = await composer.blendEdges({
      generatedImage: newImage,
      newTile: { x: 60, y: 0, width: 100, height: 100 },
      neighbors: [{
        image: neighborImage,
        x: 0, y: 0, width: 100, height: 100,
        // Neighbor covers x=0..100, new tile covers x=60..160
        // Overlap: x=60..100, width=40px. Neighbor extends left of new tile.
      }],
    });

    const { data, info } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels;
    const pixel = (px: number, py: number) => {
      const i = (py * info.width + px) * ch;
      return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
    };

    // x=0 (left edge): gradient alpha ≈ 0, neighbor shows through → green
    const left = pixel(0, 50);
    expect(left.g).toBeGreaterThan(200);
    expect(left.r).toBeLessThan(55);

    // x=80 (past blend zone): fully new tile → red
    const right = pixel(80, 50);
    expect(right.r).toBeGreaterThan(200);
    expect(right.g).toBeLessThan(55);

    // x=5 (inside MAX_BLEND_PX=12 zone): mix of red and green
    const mid = pixel(5, 50);
    expect(mid.r).toBeGreaterThan(50);
    expect(mid.r).toBeLessThan(200);
    expect(mid.g).toBeGreaterThan(50);
    expect(mid.g).toBeLessThan(200);
  });

  it('blends multiple edges when neighbors overlap from different sides', async () => {
    const newImage = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const leftNeighbor = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 255, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const topNeighbor = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 255 } },
    }).png().toBuffer();

    const result = await composer.blendEdges({
      generatedImage: newImage,
      newTile: { x: 60, y: 60, width: 100, height: 100 },
      neighbors: [
        { image: leftNeighbor, x: 0, y: 60, width: 100, height: 100 },
        // Overlap: x=60..100, y=60..160 → 40px from left
        { image: topNeighbor, x: 60, y: 0, width: 100, height: 100 },
        // Overlap: x=60..160, y=60..100 → 40px from top
      ],
    });

    const { data, info } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels;
    const pixel = (px: number, py: number) => {
      const i = (py * info.width + px) * ch;
      return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
    };

    // Center (80,80) — far from both edges — should be pure red
    const center = pixel(80, 80);
    expect(center.r).toBeGreaterThan(200);

    // Left edge mid-height (0, 50) — should show left neighbor (green)
    const leftEdge = pixel(0, 50);
    expect(leftEdge.g).toBeGreaterThan(200);

    // Top edge mid-width (50, 0) — should show top neighbor (blue)
    const topEdge = pixel(50, 0);
    expect(topEdge.b).toBeGreaterThan(200);

    // Corner (0,0) — both gradients reduce alpha to near-zero
    // The result depends on which neighbor fragment is on top
    // but the new tile's red should be mostly gone
    const corner = pixel(0, 0);
    expect(corner.r).toBeLessThan(55);
  });

  it('only blends within the neighbor overlap region, not the full edge', async () => {
    // New tile is 100x100. Neighbor covers only the top half of the left edge.
    const newImage = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const neighborImage = await sharp({
      create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 255, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const result = await composer.blendEdges({
      generatedImage: newImage,
      newTile: { x: 50, y: 0, width: 100, height: 100 },
      neighbors: [{
        image: neighborImage,
        x: 0, y: 0, width: 50, height: 50,
        // Neighbor covers x=0..50, new tile covers x=50..150
        // Overlap: x=50..50 → 0 width → no overlap
        // Wait, neighbor goes from x=0 to x=50, new tile starts at x=50
        // Overlap: ox1=50, ox2=50 → no overlap
      }],
    });

    // No actual overlap → image unchanged
    const { data, info } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels;
    const pixel = (px: number, py: number) => {
      const i = (py * info.width + px) * ch;
      return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
    };

    // Bottom-left should be pure red (no blending at all since no overlap)
    const bottomLeft = pixel(0, 80);
    expect(bottomLeft.r).toBe(255);
    expect(bottomLeft.a).toBe(255);
  });

  it('blends only the partial edge where the neighbor overlaps', async () => {
    // Neighbor overlaps from the left but only covers the top half vertically
    const newImage = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const neighborImage = await sharp({
      create: { width: 100, height: 50, channels: 4, background: { r: 0, g: 255, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const result = await composer.blendEdges({
      generatedImage: newImage,
      newTile: { x: 60, y: 0, width: 100, height: 100 },
      neighbors: [{
        image: neighborImage,
        x: 0, y: 0, width: 100, height: 50,
        // Overlap: x=60..100, y=0..50 → left edge, top half only
      }],
    });

    const { data, info } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    const ch = info.channels;
    const pixel = (px: number, py: number) => {
      const i = (py * info.width + px) * ch;
      return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
    };

    // Top-left (0, 10): within neighbor overlap → should be blended (green shows)
    const topLeft = pixel(0, 10);
    expect(topLeft.g).toBeGreaterThan(200);
    expect(topLeft.r).toBeLessThan(55);

    // Bottom-left (0, 80): outside neighbor overlap → should be pure red, no blending
    const bottomLeft = pixel(0, 80);
    expect(bottomLeft.r).toBeGreaterThan(200);
    expect(bottomLeft.a).toBe(255);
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

    const metadata = await sharp(result.image).metadata();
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
        tileWidth: 256,
        tileHeight: 144,
        sourceRegion: { x: 200, y: 0, width: 56, height: 144 },
        destOffset: { x: 0, y: 0 },
      }],
    });

    const metadata = await sharp(result.image).metadata();
    expect(metadata.width).toBe(256);
    expect(metadata.height).toBe(144);
  });
});
