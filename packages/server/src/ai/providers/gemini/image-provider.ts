import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { ImageProvider, GenerateImageParams } from '../../types.js';
import type { SceneMode } from '@playglim/shared';
import { buildPromptRules } from './prompt-rules.js';

export class GeminiImageProvider implements ImageProvider {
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
    const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
    const finalPrompt = `${params.prompt}\n\nNo text, no watermarks, no extra elements.`;

    console.log(
      `[gemini] generateImage: model=${this.model}, hasInput=${!!params.inputImage}, aspectRatio=${params.outputSize}`,
    );

    const content: Array<
      { type: 'text'; text: string } | { type: 'image'; image: Buffer; mediaType: string }
    > = [{ type: 'text', text: finalPrompt }];

    if (params.inputImage) {
      content.push({ type: 'image', image: params.inputImage, mediaType: 'image/png' });
    }

    const result = await generateText({
      model: google(this.model),
      providerOptions: {
        google: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: params.outputSize },
        },
      },
      messages: [{ role: 'user', content }],
      abortSignal: AbortSignal.timeout(240_000),
    });

    const imageFile = result.files?.find((f) => f.mediaType.startsWith('image/'));
    if (!imageFile) throw new Error('No image returned from Gemini model');
    return Buffer.from(imageFile.uint8Array);
  }
}
