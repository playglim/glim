import { generateImage } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import type { ImageProvider, GenerateImageParams } from '../../types.js';
import type { OutputSizeKey, SceneMode } from '@playglim/shared';
import { buildPromptRules } from './prompt-rules.js';

export const OPENAI_SIZE_MAP = {
  '1:1': '1024x1024',
  '3:2': '1536x1024',
  '2:3': '1024x1536',
} as const satisfies Partial<Record<OutputSizeKey, string>>;

export type OpenAiSupportedOutputSize = keyof typeof OPENAI_SIZE_MAP;

function toOpenAiSize(key: OutputSizeKey): (typeof OPENAI_SIZE_MAP)[OpenAiSupportedOutputSize] {
  const mapped = (OPENAI_SIZE_MAP as Record<string, string>)[key];
  if (!mapped) {
    throw new Error(`OpenAI image provider does not support output size '${key}'`);
  }
  return mapped as (typeof OPENAI_SIZE_MAP)[OpenAiSupportedOutputSize];
}

export class OpenAiImageProvider implements ImageProvider {
  private readonly model: string;
  private readonly apiKey: string;

  constructor(config: { apiKey: string; model: string }) {
    this.apiKey = config.apiKey;
    this.model = config.model;
  }

  getPromptEngineeringRules(sceneMode: SceneMode): string {
    return buildPromptRules(sceneMode);
  }

  async generateImage(params: GenerateImageParams): Promise<Buffer> {
    const openai = createOpenAI({ apiKey: this.apiKey });
    const size = toOpenAiSize(params.outputSize);
    const finalPrompt = `${params.prompt}\n\nNo text, no watermarks, no extra elements.`;

    console.log(
      `[openai] generateImage: model=${this.model}, hasInput=${!!params.inputImage}, size=${size}`,
    );

    const { images } = await generateImage({
      model: openai.image(this.model),
      prompt: params.inputImage
        ? { images: [params.inputImage], text: finalPrompt }
        : finalPrompt,
      size,
      providerOptions: { openai: { quality: 'high' } },
      abortSignal: AbortSignal.timeout(240_000),
    });

    const first = images[0];
    if (!first) throw new Error('No image returned from OpenAI model');
    return Buffer.from(first.uint8Array);
  }
}
