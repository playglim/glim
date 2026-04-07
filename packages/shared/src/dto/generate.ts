export interface ProcessPromptDto {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
}

export interface ProcessPromptResponse {
  processedPrompt: string;
}

export interface GenerateImageDto {
  levelId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  prompt: string;
  sketchImage?: string; // base64
  aspectRatio: string;  // e.g. '16:9'
  imageSize: string;    // '1K' | '2K' | '4K'
}

export interface GenerateImageResponse {
  tileId: string;
  imageUrl: string;
}
