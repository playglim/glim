import type { ProviderModule } from '../../types.js';
import { GeminiTextProvider } from './text-provider.js';
import { GeminiImageProvider } from './image-provider.js';

export const geminiProvider: ProviderModule = {
  id: 'gemini',
  label: 'Google Gemini',
  kinds: ['text', 'image'],
  models: [
    { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', kind: 'text', isDefault: true },
    {
      id: 'gemini-3.1-flash-image-preview',
      label: 'Gemini 3.1 Flash (image)',
      kind: 'image',
      isDefault: true,
    },
  ],
  supportedOutputSizes: ['16:9', '3:2', '4:3', '1:1', '3:4', '2:3', '9:16', '21:9'],
  createTextProvider: (cfg) => new GeminiTextProvider(cfg),
  createImageProvider: (cfg) => new GeminiImageProvider(cfg),
};
