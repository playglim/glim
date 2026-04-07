import sharp from 'sharp';

interface TileOverlap {
  image: Buffer;
  sourceRegion: { x: number; y: number; width: number; height: number };
  destOffset: { x: number; y: number };
}

interface ComposeParams {
  width: number;
  height: number;
  sketchImage?: Buffer;
  overlappingTiles: TileOverlap[];
}

export class ImageComposerService {
  async compose(params: ComposeParams): Promise<Buffer> {
    const { width, height, sketchImage, overlappingTiles } = params;

    let canvas = sharp({
      create: { width, height, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 255 } },
    });

    const composites: sharp.OverlayOptions[] = [];

    for (const tile of overlappingTiles) {
      const cropped = await sharp(tile.image)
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
      const resizedSketch = await sharp(sketchImage)
        .resize(width, height, { fit: 'fill' })
        .toBuffer();
      composites.push({ input: resizedSketch, left: 0, top: 0 });
    }

    if (composites.length > 0) {
      canvas = canvas.composite(composites);
    }

    return canvas.png().toBuffer();
  }
}
