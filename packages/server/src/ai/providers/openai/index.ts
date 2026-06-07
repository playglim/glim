import type { ProviderModule } from '../../types.js';
import type { OutputSizeKey } from '@playglim/shared';
import { OpenAiTextProvider } from './text-provider.js';
import { OpenAiImageProvider, OPENAI_SIZE_MAP } from './image-provider.js';

export const openaiProvider: ProviderModule = {
  id: 'openai',
  label: 'OpenAI',
  kinds: ['text', 'image'],
  models: [
    { id: 'gpt-5.5', label: 'GPT-5.5', kind: 'text', isDefault: true },
    { id: 'gpt-image-2', label: 'GPT Image 2', kind: 'image', isDefault: true },
  ],
  supportedOutputSizes: Object.keys(OPENAI_SIZE_MAP) as OutputSizeKey[],
  createTextProvider: (cfg) => new OpenAiTextProvider(cfg),
  createImageProvider: (cfg) => new OpenAiImageProvider(cfg),
};
