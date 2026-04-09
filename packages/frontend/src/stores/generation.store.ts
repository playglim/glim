import { create } from 'zustand';
import { api } from '../api/client.js';
import type { OutputSizeKey } from '@embers/shared';
import { OUTPUT_SIZES } from '@embers/shared';

interface GenerationState {
  userDescription: string;
  processedPrompt: string;
  isProcessingPrompt: boolean;
  isGeneratingImage: boolean;
  outputSize: OutputSizeKey;
  colorMap: Record<string, string>;

  setUserDescription: (desc: string) => void;
  setProcessedPrompt: (prompt: string) => void;
  setOutputSize: (size: OutputSizeKey) => void;
  setColorDescription: (hex: string, description: string) => void;
  processPrompt: (stylePrompt: string, themePrompt: string) => Promise<void>;
  generateImage: (params: {
    levelId: string; x: number; y: number; width: number; height: number; sketchImage?: string; stylePrompt: string;
  }) => Promise<{ tileId: string; imageUrl: string }>;
}

export const useGenerationStore = create<GenerationState>()((set, get) => ({
  userDescription: '', processedPrompt: '',
  isProcessingPrompt: false, isGeneratingImage: false,
  outputSize: '16:9' as OutputSizeKey,
  colorMap: {} as Record<string, string>,

  setUserDescription: (userDescription) => set({ userDescription }),
  setProcessedPrompt: (processedPrompt) => set({ processedPrompt }),
  setOutputSize: (outputSize) => set({ outputSize }),
  setColorDescription: (hex, description) => set((state) => ({
    colorMap: { ...state.colorMap, [hex]: description },
  })),

  processPrompt: async (stylePrompt, themePrompt) => {
    set({ isProcessingPrompt: true });
    try {
      const { processedPrompt } = await api.processPrompt({
        userDescription: get().userDescription, colorMap: get().colorMap, stylePrompt, themePrompt,
      });
      set({ processedPrompt });
    } finally {
      set({ isProcessingPrompt: false });
    }
  },

  generateImage: async (params) => {
    set({ isGeneratingImage: true });
    try {
      const { processedPrompt, userDescription, outputSize, colorMap } = get();
      const size = OUTPUT_SIZES[outputSize];
      const colorLegend = Object.entries(colorMap)
        .filter(([, desc]) => desc.trim())
        .map(([hex, desc]) => `${hex} = ${desc}`)
        .join(', ');
      const base = processedPrompt
        ? processedPrompt
        : [params.stylePrompt, userDescription].filter(Boolean).join('\n\n');
      const prompt = colorLegend
        ? `${base}\n\nSketch color meanings: ${colorLegend}`
        : base;
      const result = await api.generateImage({
        levelId: params.levelId,
        x: params.x, y: params.y,
        width: params.width, height: params.height,
        sketchImage: params.sketchImage,
        prompt,
        outputSize: size.geminiAspect,
      });
      return result;
    } finally {
      set({ isGeneratingImage: false });
    }
  },
}));
