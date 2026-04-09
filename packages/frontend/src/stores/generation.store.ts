import { create } from 'zustand';
import { api } from '../api/client.js';
import type { OutputSizeKey } from '@embers/shared';
import { OUTPUT_SIZES } from '@embers/shared';

type GenerationPhase = 'idle' | 'processing-prompt' | 'generating-image';

interface GenerationState {
  userDescription: string;
  processedPrompt: string;
  phase: GenerationPhase;
  outputSize: OutputSizeKey;
  colorMap: Record<string, string>;

  setUserDescription: (desc: string) => void;
  setOutputSize: (size: OutputSizeKey) => void;
  setColorDescription: (hex: string, description: string) => void;
  generateImage: (params: {
    levelId: string; x: number; y: number; width: number; height: number;
    sketchImage?: string; stylePrompt: string; themePrompt: string;
  }) => Promise<{ tileId: string; imageUrl: string }>;
}

export const useGenerationStore = create<GenerationState>()((set, get) => ({
  userDescription: '', processedPrompt: '',
  phase: 'idle' as GenerationPhase,
  outputSize: '16:9' as OutputSizeKey,
  colorMap: {} as Record<string, string>,

  setUserDescription: (userDescription) => set({ userDescription }),
  setOutputSize: (outputSize) => set({ outputSize }),
  setColorDescription: (hex, description) => set((state) => ({
    colorMap: { ...state.colorMap, [hex]: description },
  })),

  generateImage: async (params) => {
    try {
      // Phase 1: Process prompt via AI
      set({ phase: 'processing-prompt' });
      const { userDescription, colorMap, outputSize } = get();
      const { processedPrompt } = await api.processPrompt({
        userDescription,
        colorMap,
        stylePrompt: params.stylePrompt,
        themePrompt: params.themePrompt,
      });
      set({ processedPrompt });

      // Phase 2: Generate image
      set({ phase: 'generating-image' });
      const size = OUTPUT_SIZES[outputSize];
      const result = await api.generateImage({
        levelId: params.levelId,
        x: params.x, y: params.y,
        width: params.width, height: params.height,
        sketchImage: params.sketchImage,
        prompt: processedPrompt,
        outputSize: size.geminiAspect,
      });
      return result;
    } finally {
      set({ phase: 'idle' });
    }
  },
}));
