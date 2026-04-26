import { generateText } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import type { TextProvider } from '../../types.js';

export class OpenAiTextProvider implements TextProvider {
  private readonly model: string;
  private readonly apiKey: string;

  constructor(config: { apiKey: string; model: string }) {
    this.apiKey = config.apiKey;
    this.model = config.model;
  }

  async generateText(params: { system: string; user: string }): Promise<string> {
    const openai = createOpenAI({ apiKey: this.apiKey });
    const { text } = await generateText({
      model: openai(this.model),
      system: params.system,
      prompt: params.user,
    });
    return text;
  }
}
