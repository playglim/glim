import { generateText } from 'ai';
import { google } from '@ai-sdk/google';

interface AIServiceConfig {
  textModel: string;
  imageModel: string;
}

interface ProcessPromptParams {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
  themePrompt: string;
}

interface GenerateImageParams {
  prompt: string;
  inputImage?: Buffer;
  outputSize: string;
}

export class AIService {
  private textModel: string;
  private imageModel: string;

  constructor(config: AIServiceConfig) {
    this.textModel = config.textModel;
    this.imageModel = config.imageModel;
  }

  async processPrompt(params: ProcessPromptParams): Promise<string> {
    const colorDescription = Object.entries(params.colorMap)
      .filter(([, meaning]) => meaning.trim())
      .map(([hex, meaning]) => `${hex} = ${meaning}`)
      .join(', ');

    const userMessage = [
      `<style>${params.stylePrompt}</style>`,
      `<theme>${params.themePrompt}</theme>`,
      `<scene>${params.userDescription}</scene>`,
      colorDescription ? `<sketch-colors>${colorDescription}</sketch-colors>` : '',
    ].filter(Boolean).join('\n');

    const { text } = await generateText({
      model: google(this.textModel),
      system: `You are a prompt engineer specializing in 2D side-scrolling platformer art generation for Google Gemini image model.

INPUT: You receive four XML-tagged sections:
- <style>: The visual art style. This is a high-priority anchor — preserve these exact phrases in your output. Do not rephrase or omit style descriptors unless they conflict or repeat.
- <theme>: The biome/environment. This is a high-priority anchor — preserve the core theme description closely. Only rephrase for flow, never change meaning.
- <scene>: The specific scene to depict. Transform this into vivid visual description.
- <sketch-colors>: Hex-to-meaning mapping for the color-coded sketch image that will be sent alongside the prompt. You MUST include these mappings EXACTLY as provided at the end of your output in the format: "Sketch color meanings: #hex = description, #hex = description". Do NOT alter hex values, do NOT change color descriptions, do NOT omit any color. The image model receives the sketch image and needs this legend to interpret it correctly. If no <sketch-colors> section is provided, skip this part entirely.

OUTPUT RULES:
1. Write a single flat descriptive paragraph — what the scene LOOKS LIKE, not instructions to an AI.
2. Start with the subject/scene, then environment, then style and lighting. This ordering is optimized for Gemini.
3. Preserve <style> and <theme> phrases as closely as possible — they are anchors for visual consistency across multiple generations. Only adapt them if needed for grammatical flow.
4. The <scene> section is where your creativity applies — expand it into specific visual details: materials, textures, depth, lighting direction, color palette.
5. Write in English regardless of input language.
6. Keep under 150 words. Be direct — no filler, no politeness.
7. Avoid repetition — if style already says "warm earth tones", don't add "warm colors" from the scene.
8. Structure the output well — clear, concise, no redundancy.
9. End the descriptive paragraph with: "No text, no watermarks, no extra elements."
10. Then on a new line, append the sketch color meanings exactly as provided.
11. Do NOT mention game mechanics, player actions, or UI elements.`,
      prompt: userMessage,
    });

    return text;
  }

  buildFinalPrompt(params: GenerateImageParams): string {
    return `${params.prompt}\n\nNo text, no watermarks, no extra elements.`;
  }

  async generateImage(params: GenerateImageParams): Promise<Buffer> {
    const finalPrompt = this.buildFinalPrompt(params);

    console.log(`[ai] generateImage: model=${this.imageModel}, hasInput=${!!params.inputImage}, aspectRatio=${params.outputSize}`);

    const messages: Array<{ role: 'user'; content: Array<{ type: string; text?: string; image?: Buffer; mediaType?: string }> }> = [
      {
        role: 'user' as const,
        content: [
          { type: 'text', text: finalPrompt },
        ],
      },
    ];

    if (params.inputImage) {
      messages[0].content.push({
        type: 'image',
        image: params.inputImage,
        mediaType: 'image/png',
      });
    }

    const result = await generateText({
      model: google(this.imageModel),
      providerOptions: {
        google: {
          responseModalities: ['IMAGE'],
          imageConfig: {
            aspectRatio: params.outputSize,
          },
        },
      },
      messages,
      abortSignal: AbortSignal.timeout(240_000),
    });

    const imageFile = result.files?.find((f) => f.mediaType.startsWith('image/'));
    if (!imageFile) {
      throw new Error('No image returned from Gemini model');
    }

    return Buffer.from(imageFile.uint8Array);
  }
}
