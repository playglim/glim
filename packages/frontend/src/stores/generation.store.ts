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
    levelId: string; x: number; y: number; width: number; height: number; sketchImage?: string; stylePrompt: string;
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

  generateImage: async (params: {
    levelId: string; x: number; y: number; width: number; height: number;
    sketchImage?: string; stylePrompt: string;
  }) => {
    set({ isGeneratingImage: true });
    try {
      const { processedPrompt, userDescription, aspectRatio } = get();
      const imageSize = useEditorStore.getState().imageSize;
      // If user ran "Process Prompt", use the AI-refined version.
      // Otherwise, concatenate style prompt + user description directly.
      const prompt = processedPrompt
        ? processedPrompt
        : [params.stylePrompt, userDescription].filter(Boolean).join('\n\n');
      const result = await api.generateImage({
        levelId: params.levelId,
        x: params.x, y: params.y,
        width: params.width, height: params.height,
        sketchImage: params.sketchImage,
        prompt,
        aspectRatio,
        imageSize,
      });
      return result;
    } finally {
      set({ isGeneratingImage: false });
    }
  },
}));
