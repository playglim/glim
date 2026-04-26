import sharp from 'sharp';

interface TileOverlap {
  image: Buffer;
  tileWidth: number;
  tileHeight: number;
  sourceRegion: { x: number; y: number; width: number; height: number };
  destOffset: { x: number; y: number };
}

interface ComposeParams {
  width: number;
  height: number;
  sketchImage?: Buffer;
  overlappingTiles: TileOverlap[];
}

export interface BlendNeighbor {
  image: Buffer;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BlendEdgesParams {
  generatedImage: Buffer;
  newTile: { x: number; y: number; width: number; height: number };
  neighbors: BlendNeighbor[];
}

const MAX_BLEND_PX = 12;

export class ImageComposerService {
  async compose(params: ComposeParams): Promise<{ image: Buffer }> {
    const { width, height, sketchImage, overlappingTiles } = params;

    let canvas = sharp({
      create: { width, height, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } },
    });

    const composites: sharp.OverlayOptions[] = [];

    for (const tile of overlappingTiles) {
      const resized = await sharp(tile.image)
        .resize(tile.tileWidth, tile.tileHeight, { fit: 'fill' })
        .toBuffer();

      const cropped = await sharp(resized)
        .extract({
          left: tile.sourceRegion.x,
          top: tile.sourceRegion.y,
          width: tile.sourceRegion.width,
          height: tile.sourceRegion.height,
        })
        .toBuffer();

      composites.push({
        input: cropped,
        left: tile.destOffset.x,
        top: tile.destOffset.y,
      });
    }

    if (sketchImage) {
      composites.push({ input: sketchImage, left: 0, top: 0 });
    }

    if (composites.length > 0) {
      canvas = canvas.composite(composites);
    }

    return { image: await canvas.png().toBuffer() };
  }

  async blendEdges(params: BlendEdgesParams): Promise<Buffer> {
    const { generatedImage, newTile, neighbors } = params;
    if (neighbors.length === 0) return generatedImage;

    const genMeta = await sharp(generatedImage).metadata();
    const pixelW = genMeta.width!;
    const pixelH = genMeta.height!;
    const scaleX = pixelW / newTile.width;
    const scaleY = pixelH / newTile.height;

    interface BlendZone {
      pxY1: number; pxY2: number;
      pxX1: number; pxX2: number;
      blendL: number; blendR: number; blendT: number; blendB: number;
    }

    const zones: BlendZone[] = [];
    const fragmentComposites: sharp.OverlayOptions[] = [];

    for (const neighbor of neighbors) {
      const ox1 = Math.max(neighbor.x, newTile.x);
      const oy1 = Math.max(neighbor.y, newTile.y);
      const ox2 = Math.min(neighbor.x + neighbor.width, newTile.x + newTile.width);
      const oy2 = Math.min(neighbor.y + neighbor.height, newTile.y + newTile.height);
      if (ox2 <= ox1 || oy2 <= oy1) continue;

      const localW = ox2 - ox1;
      const localH = oy2 - oy1;

      const extendsLeft = neighbor.x < newTile.x;
      const extendsRight = neighbor.x + neighbor.width > newTile.x + newTile.width;
      const extendsTop = neighbor.y < newTile.y;
      const extendsBottom = neighbor.y + neighbor.height > newTile.y + newTile.height;

      // Overlap in pixel space – snap to canvas edges to avoid rounding gaps
      const pxX1 = ox1 === newTile.x ? 0 : Math.round((ox1 - newTile.x) * scaleX);
      const pxY1 = oy1 === newTile.y ? 0 : Math.round((oy1 - newTile.y) * scaleY);
      const pxX2 = ox2 === newTile.x + newTile.width ? pixelW : Math.round((ox2 - newTile.x) * scaleX);
      const pxY2 = oy2 === newTile.y + newTile.height ? pixelH : Math.round((oy2 - newTile.y) * scaleY);

      zones.push({
        pxX1, pxY1, pxX2, pxY2,
        blendL: extendsLeft ? Math.round(Math.min(localW, MAX_BLEND_PX) * scaleX) : 0,
        blendR: extendsRight ? Math.round(Math.min(localW, MAX_BLEND_PX) * scaleX) : 0,
        blendT: extendsTop ? Math.round(Math.min(localH, MAX_BLEND_PX) * scaleY) : 0,
        blendB: extendsBottom ? Math.round(Math.min(localH, MAX_BLEND_PX) * scaleY) : 0,
      });

      // Extract neighbor fragment for the overlap zone
      const nMeta = await sharp(neighbor.image).metadata();
      const nScaleX = nMeta.width! / neighbor.width;
      const nScaleY = nMeta.height! / neighbor.height;

      const extractLeft = Math.round((ox1 - neighbor.x) * nScaleX);
      const extractTop = Math.round((oy1 - neighbor.y) * nScaleY);
      const extractW = Math.round(localW * nScaleX);
      const extractH = Math.round(localH * nScaleY);
      const targetW = pxX2 - pxX1;
      const targetH = pxY2 - pxY1;

      const fragment = await sharp(neighbor.image)
        .extract({ left: extractLeft, top: extractTop, width: extractW, height: extractH })
        .resize(targetW, targetH, { fit: 'fill' })
        .ensureAlpha()
        .png()
        .toBuffer();

      fragmentComposites.push({ input: fragment, left: pxX1, top: pxY1 });
    }

    const hasAnyBlend = zones.some(z => z.blendL > 0 || z.blendR > 0 || z.blendT > 0 || z.blendB > 0);
    if (!hasAnyBlend) return generatedImage;

    // Build RGBA alpha mask — only reduce alpha where neighbors actually overlap
    const rgba = Buffer.alloc(pixelW * pixelH * 4);
    for (let y = 0; y < pixelH; y++) {
      for (let x = 0; x < pixelW; x++) {
        const i = (y * pixelW + x) * 4;
        let a = 1;

        for (const zone of zones) {
          if (zone.blendL > 0 && y >= zone.pxY1 && y < zone.pxY2 && x < zone.blendL) {
            a *= Math.min(x / zone.blendL, 1);
          }
          if (zone.blendR > 0 && y >= zone.pxY1 && y < zone.pxY2 && x >= pixelW - zone.blendR) {
            a *= Math.min((pixelW - 1 - x) / zone.blendR, 1);
          }
          if (zone.blendT > 0 && x >= zone.pxX1 && x < zone.pxX2 && y < zone.blendT) {
            a *= Math.min(y / zone.blendT, 1);
          }
          if (zone.blendB > 0 && x >= zone.pxX1 && x < zone.pxX2 && y >= pixelH - zone.blendB) {
            a *= Math.min((pixelH - 1 - y) / zone.blendB, 1);
          }
        }

        rgba[i] = 255;
        rgba[i + 1] = 255;
        rgba[i + 2] = 255;
        rgba[i + 3] = Math.round(a * 255);
      }
    }

    const mask = await sharp(rgba, { raw: { width: pixelW, height: pixelH, channels: 4 } })
      .png()
      .toBuffer();

    const masked = await sharp(generatedImage)
      .ensureAlpha()
      .composite([{ input: mask, blend: 'dest-in' as const }])
      .png()
      .toBuffer();

    const background = await sharp({
      create: { width: pixelW, height: pixelH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite(fragmentComposites)
      .png()
      .toBuffer();

    return sharp(background)
      .composite([{ input: masked }])
      .png()
      .toBuffer();
  }
}
