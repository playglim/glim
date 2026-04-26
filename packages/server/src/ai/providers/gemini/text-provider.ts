import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { TextProvider } from '../../types.js';

export class GeminiTextProvider implements TextProvider {
  private readonly model: string;
  private readonly apiKey: string;

  constructor(config: { apiKey: string; model: string }) {
    this.apiKey = config.apiKey;
    this.model = config.model;
  }

  async generateText(params: { system: string; user: string }): Promise<string> {
    const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
    const { text } = await generateText({
      model: google(this.model),
      system: params.system,
      prompt: params.user,
    });
    return text;
  }
}
