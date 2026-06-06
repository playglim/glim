import { create } from 'zustand';
import { api } from '../api/client.js';
import type { OutputSizeKey, RegionScaleKey } from '@playglim/shared';

type GenerationPhase = 'idle' | 'processing-prompt' | 'generating-image';

interface GenerationState {
  userDescription: string;
  processedPrompt: string;
  phase: GenerationPhase;
  outputSize: OutputSizeKey;
  regionScale: RegionScaleKey;
  colorMap: Record<string, string>;

  setUserDescription: (desc: string) => void;
  setOutputSize: (size: OutputSizeKey) => void;
  setRegionScale: (scale: RegionScaleKey) => void;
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
  regionScale: 'M' as RegionScaleKey,
  colorMap: {} as Record<string, string>,

  setUserDescription: (userDescription) => set({ userDescription }),
  setOutputSize: (outputSize) => set({ outputSize }),
  setRegionScale: (regionScale) => set({ regionScale }),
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
      const { useEditorStore } = await import('./editor.store.js');
      const layerId = useEditorStore.getState().activeLayerId;
      if (!layerId) throw new Error('No active layer selected');
      const result = await api.generateImage({
        levelId: params.levelId,
        x: params.x, y: params.y,
        width: params.width, height: params.height,
        sketchImage: params.sketchImage,
        prompt: processedPrompt,
        outputSize,
        layerId,
      });
      return result;
    } finally {
      set({ phase: 'idle' });
    }
  },
}));
