import { create } from 'zustand';
import { api } from '../api/client.js';
import { useEditorStore } from './editor.store.js';

interface GenerationState {
  userDescription: string;
  processedPrompt: string;
  isProcessingPrompt: boolean;
  isGeneratingImage: boolean;
  aspectRatio: string;

  setUserDescription: (desc: string) => void;
  setProcessedPrompt: (prompt: string) => void;
  setAspectRatio: (ratio: string) => void;
  processPrompt: (stylePrompt: string, colorMap: Record<string, string>) => Promise<void>;
  generateImage: (params: {
    levelId: string; x: number; y: number; width: number; height: number; sketchImage?: string;
  }) => Promise<{ tileId: string; imageUrl: string }>;
}

export const useGenerationStore = create<GenerationState>()((set, get) => ({
  userDescription: '', processedPrompt: '',
  isProcessingPrompt: false, isGeneratingImage: false,
  aspectRatio: '16:9',

  setUserDescription: (userDescription) => set({ userDescription }),
  setProcessedPrompt: (processedPrompt) => set({ processedPrompt }),
  setAspectRatio: (aspectRatio) => set({ aspectRatio }),

  processPrompt: async (stylePrompt, colorMap) => {
    set({ isProcessingPrompt: true });
    try {
      const { processedPrompt } = await api.processPrompt({
        userDescription: get().userDescription, colorMap, stylePrompt,
      });
      set({ processedPrompt });
    } finally {
      set({ isProcessingPrompt: false });
    }
  },

  generateImage: async (params) => {
    set({ isGeneratingImage: true });
    try {
      const aspectRatio = get().aspectRatio;
      const imageSize = useEditorStore.getState().imageSize;
      const result = await api.generateImage({
        ...params,
        prompt: get().processedPrompt,
        aspectRatio,
        imageSize,
      });
      return result;
    } finally {
      set({ isGeneratingImage: false });
    }
  },
}));
