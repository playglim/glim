import type { ProviderModule } from '../../types.js';
import { OpenAiTextProvider } from './text-provider.js';
import { OpenAiImageProvider } from './image-provider.js';

export const openaiProvider: ProviderModule = {
  id: 'openai',
  label: 'OpenAI',
  kinds: ['text', 'image'],
  models: [
    { id: 'gpt-5.4', label: 'GPT-5.4', kind: 'text', isDefault: true },
    { id: 'gpt-image-2', label: 'GPT Image 2', kind: 'image', isDefault: true },
  ],
  supportedOutputSizes: ['3:2', '1:1', '2:3'],
  createTextProvider: (cfg) => new OpenAiTextProvider(cfg),
  createImageProvider: (cfg) => new OpenAiImageProvider(cfg),
};
