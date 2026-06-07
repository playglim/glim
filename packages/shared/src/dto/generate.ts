import type { SceneMode } from '../constants/scene-modes.js';

export interface ProcessPromptDto {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
  themePrompt: string;
  sceneMode: SceneMode;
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
  outputSize: string;   // '1024x1024' | '1536x1024' | '1024x1536'
  quality: string;      // 'low' | 'medium' | 'high'
}

export interface GenerateImageResponse {
  tileId: string;
  imageUrl: string;
}
