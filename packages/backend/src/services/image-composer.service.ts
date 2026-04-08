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

interface BlendNeighbor {
  image: Buffer;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface BlendEdgesParams {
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
    const { generatedImage, neighbors } = params;
    if (neighbors.length === 0) return generatedImage;
    return generatedImage;
  }
}
