import { generateImage } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import type { ImageProvider, GenerateImageParams } from '../../types.js';
import type { OutputSizeKey } from '@embers/shared';
import { OPENAI_PROMPT_ENGINEERING_RULES } from './prompt-rules.js';

const SIZE_MAP: Record<string, '1024x1024' | '1536x1024' | '1024x1536'> = {
  '1:1': '1024x1024',
  '3:2': '1536x1024',
  '2:3': '1024x1536',
};

function toOpenAiSize(key: OutputSizeKey): '1024x1024' | '1536x1024' | '1024x1536' {
  const mapped = SIZE_MAP[key];
  if (!mapped) {
    throw new Error(`OpenAI image provider does not support output size '${key}'`);
  }
  return mapped;
}

export class OpenAiImageProvider implements ImageProvider {
  private readonly model: string;
  private readonly apiKey: string;

  constructor(config: { apiKey: string; model: string }) {
    this.apiKey = config.apiKey;
    this.model = config.model;
  }

  getPromptEngineeringRules(): string {
    return OPENAI_PROMPT_ENGINEERING_RULES;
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
