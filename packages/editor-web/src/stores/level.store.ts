import { create } from 'zustand';
import { api } from '../api/client.js';

interface LevelState {
  levels: any[];
  currentLevel: any | null;
  loadLevels: () => Promise<void>;
  selectLevel: (level: any) => void;
  createLevel: (name: string, stylePrompt?: string) => Promise<void>;
  updateCurrentLevel: (data: { name?: string; stylePrompt?: string; themePrompt?: string }) => void;
}

export const useLevelStore = create<LevelState>()((set, get) => ({
  levels: [],
  currentLevel: null,
  loadLevels: async () => {
    const levels = await api.listLevels();
    set({ levels });
  },
  selectLevel: (level) => set({ currentLevel: level }),
  createLevel: async (name, stylePrompt) => {
    const level = await api.createLevel({ name, stylePrompt: stylePrompt ?? '' });
    set((state) => ({ levels: [level, ...state.levels], currentLevel: level }));
  },
  updateCurrentLevel: (data) => set((state) => ({
    currentLevel: state.currentLevel ? { ...state.currentLevel, ...data } : null,
  })),
}));
