export const ASPECT_RATIOS = {
  '16:9': { width: 16, height: 9 },
  '1:1': { width: 1, height: 1 },
  '9:16': { width: 9, height: 16 },
  '3:2': { width: 3, height: 2 },
  '4:3': { width: 4, height: 3 },
  '3:4': { width: 3, height: 4 },
} as const;

export type AspectRatioKey = keyof typeof ASPECT_RATIOS;

export const IMAGE_SIZES = {
  '1K': 1024,
  '2K': 2048,
  '4K': 4096,
} as const;

export type ImageSizeKey = keyof typeof IMAGE_SIZES;

/**
 * Calculate pixel dimensions for a given aspect ratio and image size.
 * The imageSize defines the longest side.
 */
export function getRegionDimensions(aspectRatio: AspectRatioKey, imageSize: ImageSizeKey): { width: number; height: number } {
  const ratio = ASPECT_RATIOS[aspectRatio];
  const maxSide = IMAGE_SIZES[imageSize];

  if (ratio.width >= ratio.height) {
    return {
      width: maxSide,
      height: Math.round(maxSide * ratio.height / ratio.width),
    };
  } else {
    return {
      width: Math.round(maxSide * ratio.width / ratio.height),
      height: maxSide,
    };
  }
}
