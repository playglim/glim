export const ASPECT_RATIOS = {
  '16:9': { width: 16, height: 9 },
  '1:1': { width: 1, height: 1 },
  '9:16': { width: 9, height: 16 },
  '3:2': { width: 3, height: 2 },
} as const;

export type AspectRatioKey = keyof typeof ASPECT_RATIOS;
