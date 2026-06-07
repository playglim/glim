import type {
  TextProvider,
  ImageProvider,
  ProcessPromptParams,
  GenerateImageParams,
} from './types.js';

function buildUserMessage(params: ProcessPromptParams): string {
  const colorDescription = Object.entries(params.colorMap)
    .filter(([, meaning]) => meaning.trim())
    .map(([hex, meaning]) => `${hex} = ${meaning}`)
    .join(', ');

  return [
    `<style>${params.stylePrompt}</style>`,
    `<theme>${params.themePrompt}</theme>`,
    `<scene>${params.userDescription}</scene>`,
    colorDescription ? `<sketch-colors>${colorDescription}</sketch-colors>` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export class AIService {
  constructor(
    private readonly textProvider: TextProvider,
    private readonly imageProvider: ImageProvider,
  ) {}

  async processPrompt(params: ProcessPromptParams): Promise<string> {
    return this.textProvider.generateText({
      system: this.imageProvider.getPromptEngineeringRules(params.sceneMode),
      user: buildUserMessage(params),
    });
  }

  buildFinalPrompt(params: { prompt: string }): string {
    return `${params.prompt}\n\nNo text, no watermarks, no extra elements.`;
  }

  async generateImage(params: GenerateImageParams): Promise<Buffer> {
    return this.imageProvider.generateImage(params);
  }
}
