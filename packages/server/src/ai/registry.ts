import type { ProviderModule } from './types.js';
import { geminiProvider } from './providers/gemini/index.js';
import { openaiProvider } from './providers/openai/index.js';

const providers: ProviderModule[] = [geminiProvider, openaiProvider];

export const registry = {
  all(): ProviderModule[] {
    return providers;
  },
  get(id: string): ProviderModule | undefined {
    return providers.find((p) => p.id === id);
  },
};
