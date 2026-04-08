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

const MAX_BLEND_PX = 48;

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

    let leftBlend = 0, rightBlend = 0, topBlend = 0, bottomBlend = 0;
    const fragmentComposites: sharp.OverlayOptions[] = [];

    for (const neighbor of neighbors) {
      // Overlap in world space
      const ox1 = Math.max(neighbor.x, newTile.x);
      const oy1 = Math.max(neighbor.y, newTile.y);
      const ox2 = Math.min(neighbor.x + neighbor.width, newTile.x + newTile.width);
      const oy2 = Math.min(neighbor.y + neighbor.height, newTile.y + newTile.height);
      if (ox2 <= ox1 || oy2 <= oy1) continue;

      const localW = ox2 - ox1;
      const localH = oy2 - oy1;

      // Which edges does this neighbor extend beyond?
      if (neighbor.x < newTile.x)
        leftBlend = Math.max(leftBlend, Math.min(localW, MAX_BLEND_PX));
      if (neighbor.x + neighbor.width > newTile.x + newTile.width)
        rightBlend = Math.max(rightBlend, Math.min(localW, MAX_BLEND_PX));
      if (neighbor.y < newTile.y)
        topBlend = Math.max(topBlend, Math.min(localH, MAX_BLEND_PX));
      if (neighbor.y + neighbor.height > newTile.y + newTile.height)
        bottomBlend = Math.max(bottomBlend, Math.min(localH, MAX_BLEND_PX));

      // Extract neighbor fragment for the overlap zone
      const nMeta = await sharp(neighbor.image).metadata();
      const nScaleX = nMeta.width! / neighbor.width;
      const nScaleY = nMeta.height! / neighbor.height;

      const extractLeft = Math.round((ox1 - neighbor.x) * nScaleX);
      const extractTop = Math.round((oy1 - neighbor.y) * nScaleY);
      const extractW = Math.round(localW * nScaleX);
      const extractH = Math.round(localH * nScaleY);
      const targetW = Math.round(localW * scaleX);
      const targetH = Math.round(localH * scaleY);
      const targetX = Math.round((ox1 - newTile.x) * scaleX);
      const targetY = Math.round((oy1 - newTile.y) * scaleY);

      const fragment = await sharp(neighbor.image)
        .extract({ left: extractLeft, top: extractTop, width: extractW, height: extractH })
        .resize(targetW, targetH, { fit: 'fill' })
        .ensureAlpha()
        .png()
        .toBuffer();

      fragmentComposites.push({ input: fragment, left: targetX, top: targetY });
    }

    if (leftBlend === 0 && rightBlend === 0 && topBlend === 0 && bottomBlend === 0) {
      return generatedImage;
    }

    // Scale blend widths to pixel space
    const pxL = Math.round(leftBlend * scaleX);
    const pxR = Math.round(rightBlend * scaleX);
    const pxT = Math.round(topBlend * scaleY);
    const pxB = Math.round(bottomBlend * scaleY);

    // Build RGBA alpha mask
    const rgba = Buffer.alloc(pixelW * pixelH * 4);
    for (let y = 0; y < pixelH; y++) {
      for (let x = 0; x < pixelW; x++) {
        const i = (y * pixelW + x) * 4;
        let a = 1;
        if (pxL > 0) a *= Math.min(x / pxL, 1);
        if (pxR > 0) a *= Math.min((pixelW - 1 - x) / pxR, 1);
        if (pxT > 0) a *= Math.min(y / pxT, 1);
        if (pxB > 0) a *= Math.min((pixelH - 1 - y) / pxB, 1);
        rgba[i] = 255;
        rgba[i + 1] = 255;
        rgba[i + 2] = 255;
        rgba[i + 3] = Math.round(a * 255);
      }
    }

    const mask = await sharp(rgba, { raw: { width: pixelW, height: pixelH, channels: 4 } })
      .png()
      .toBuffer();

    // Apply mask to generated image (edges become transparent)
    const masked = await sharp(generatedImage)
      .ensureAlpha()
      .composite([{ input: mask, blend: 'dest-in' as const }])
      .png()
      .toBuffer();

    // Build background canvas with neighbor fragments
    const background = await sharp({
      create: { width: pixelW, height: pixelH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite(fragmentComposites)
      .png()
      .toBuffer();

    // Composite masked new tile over neighbor background
    return sharp(background)
      .composite([{ input: masked }])
      .png()
      .toBuffer();
  }
}
