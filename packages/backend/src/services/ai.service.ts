import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { google } from '@ai-sdk/google';

interface AIServiceConfig {
  textModel: string;
  imageModel: string;
}

interface ProcessPromptParams {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
}

interface GenerateImageParams {
  prompt: string;
  inputImage?: Buffer;
  aspectRatio: string;
  imageSize: string;
  stylePrompt?: string;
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
      .map(([hex, meaning]) => `${hex} = ${meaning}`)
      .join(', ');

    const { text } = await generateText({
      model: openai(this.textModel),
      system: `You are a prompt engineer specializing in game level art generation.
You receive a user's description of what they want in a game level section, along with their art style and color-coded sketch meanings.
Your job is to produce a detailed, professional image generation prompt that will create beautiful 2D side-scrolling platformer level art.
Focus on visual details, lighting, atmosphere, and composition. Keep the prompt under 200 words.
Do NOT include any text about game mechanics — only visual description.`,
      prompt: `Art style: ${params.stylePrompt}
Color sketch meanings: ${colorDescription}
User wants: ${params.userDescription}

Generate an image prompt:`,
    });

    return text;
  }

  async generateImage(params: GenerateImageParams): Promise<Buffer> {
    const fullPrompt = params.stylePrompt
      ? `${params.stylePrompt}\n\n${params.prompt}`
      : params.prompt;

    const messages: Array<{ role: 'user'; content: Array<{ type: string; text?: string; image?: Buffer; mediaType?: string }> }> = [
      {
        role: 'user' as const,
        content: [
          { type: 'text', text: fullPrompt },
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
            aspectRatio: params.aspectRatio,
            imageSize: params.imageSize,
          },
        },
      },
      messages,
    });

    const imageFile = result.files?.find((f) => f.mediaType.startsWith('image/'));
    if (!imageFile) {
      throw new Error('No image returned from Gemini model');
    }

    return Buffer.from(imageFile.uint8Array);
  }
}
