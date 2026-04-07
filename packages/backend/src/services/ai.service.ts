import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { NanoBananaProvider } from '../ai-providers/nanobanana.provider.js';

interface AIServiceConfig {
  nanobananaApiUrl: string;
  nanobananaApiKey: string;
}

interface ProcessPromptParams {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
}

interface GenerateImageParams {
  prompt: string;
  inputImage?: Buffer;
  aspectRatio?: string;
  stylePrompt?: string;
}

export class AIService {
  private nanobanana: NanoBananaProvider;

  constructor(config: AIServiceConfig) {
    this.nanobanana = new NanoBananaProvider({
      apiUrl: config.nanobananaApiUrl,
      apiKey: config.nanobananaApiKey,
    });
  }

  async processPrompt(params: ProcessPromptParams): Promise<string> {
    const colorDescription = Object.entries(params.colorMap)
      .map(([hex, meaning]) => `${hex} = ${meaning}`)
      .join(', ');

    const { text } = await generateText({
      model: openai('gpt-4o'),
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
    return this.nanobanana.generate({
      prompt: params.prompt,
      inputImage: params.inputImage,
      aspectRatio: params.aspectRatio,
      stylePrompt: params.stylePrompt,
    });
  }
}
