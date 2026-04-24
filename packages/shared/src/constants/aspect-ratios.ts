export const OUTPUT_SIZES = {
  '16:9':  { width: 1536, height: 864,  label: '16:9' },
  '3:2':   { width: 1536, height: 1024, label: '3:2' },
  '4:3':   { width: 1365, height: 1024, label: '4:3' },
  '1:1':   { width: 1024, height: 1024, label: '1:1' },
  '3:4':   { width: 1024, height: 1365, label: '3:4' },
  '2:3':   { width: 1024, height: 1536, label: '2:3' },
  '9:16':  { width: 864,  height: 1536, label: '9:16' },
  '21:9':  { width: 1536, height: 658,  label: '21:9' },
} as const;

export type OutputSizeKey = keyof typeof OUTPUT_SIZES;

// Backwards-compat aliases kept only because other files import them by these names.
export const ASPECT_RATIOS = OUTPUT_SIZES;
export type AspectRatioKey = OutputSizeKey;
export const IMAGE_SIZES = { '1K': 1024 } as const;
export type ImageSizeKey = keyof typeof IMAGE_SIZES;

export const REGION_SCALES = {
  S: { factor: 0.5, label: 'S' },
  M: { factor: 1,   label: 'M' },
  L: { factor: 2,   label: 'L' },
} as const;

export type RegionScaleKey = keyof typeof REGION_SCALES;

export function getRegionDimensions(outputSize: OutputSizeKey, scale: RegionScaleKey = 'M'): { width: number; height: number } {
  const size = OUTPUT_SIZES[outputSize];
  const factor = REGION_SCALES[scale].factor;
  return { width: Math.round(size.width * factor), height: Math.round(size.height * factor) };
}
