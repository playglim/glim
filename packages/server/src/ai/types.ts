import type { OutputSizeKey, SceneMode } from '@playglim/shared';

export interface ProcessPromptParams {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
  themePrompt: string;
  sceneMode: SceneMode;
}

export interface GenerateImageParams {
  prompt: string;
  inputImage?: Buffer;
  outputSize: OutputSizeKey;
}

export interface TextProvider {
  generateText(params: { system: string; user: string }): Promise<string>;
}

export interface ImageProvider {
  generateImage(params: GenerateImageParams): Promise<Buffer>;
  getPromptEngineeringRules(sceneMode: SceneMode): string;
}

export type ProviderKind = 'text' | 'image';

export interface ProviderModelDescriptor {
  id: string;
  label: string;
  kind: ProviderKind;
  isDefault?: boolean;
}

export interface ProviderModule {
  id: string;
  label: string;
  kinds: ProviderKind[];
  models: ProviderModelDescriptor[];
  supportedOutputSizes: OutputSizeKey[];
  createTextProvider(config: { apiKey: string; model: string }): TextProvider;
  createImageProvider(config: { apiKey: string; model: string }): ImageProvider;
}

export class ProvidersNotConfiguredError extends Error {
  constructor(public readonly missing: string[]) {
    super(`Providers not configured: ${missing.join(', ')}`);
    this.name = 'ProvidersNotConfiguredError';
  }
}
