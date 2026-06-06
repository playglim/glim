import { create } from 'zustand';
import { api } from '../api/client.js';
import type { Layer } from '@playglim/shared';

interface LevelState {
  levels: any[];
  currentLevel: any | null;
  loadLevels: () => Promise<void>;
  selectLevel: (level: any) => Promise<void>;
  refreshCurrentLevel: () => Promise<void>;
  createLevel: (name: string, stylePrompt?: string) => Promise<void>;
  updateCurrentLevel: (data: { name?: string; stylePrompt?: string; themePrompt?: string }) => void;
  addLayer: (name: string) => Promise<Layer | null>;
  renameLayer: (id: string, name: string) => Promise<void>;
  updateLayerProps: (id: string, data: { opacity?: number; parallax?: number }) => Promise<void>;
  reorderLayers: (layerIds: string[]) => Promise<void>;
  deleteLayer: (id: string) => Promise<void>;
}

const patchLayer = (level: any, updated: any) => ({
  ...level,
  layers: level.layers.map((l: Layer) => (l.id === updated.id ? updated : l)),
});

export const useLevelStore = create<LevelState>()((set, get) => ({
  levels: [],
  currentLevel: null,
  loadLevels: async () => {
    const levels = await api.listLevels();
    set({ levels });
  },
  selectLevel: async (level) => {
    const full = await api.getLevel(level.id);
    set({ currentLevel: full });
  },
  refreshCurrentLevel: async () => {
    const level = get().currentLevel;
    if (!level) return;
    const full = await api.getLevel(level.id);
    set({ currentLevel: full });
  },
  createLevel: async (name, stylePrompt) => {
    const level = await api.createLevel({ name, stylePrompt: stylePrompt ?? '' });
    set((state) => ({ levels: [level, ...state.levels], currentLevel: level }));
  },
  updateCurrentLevel: (data) => set((state) => ({
    currentLevel: state.currentLevel ? { ...state.currentLevel, ...data } : null,
  })),

  addLayer: async (name) => {
    const level = get().currentLevel;
    if (!level) return null;
    const layer = await api.createLayer(level.id, { name });
    set((state) => ({
      currentLevel: state.currentLevel
        ? { ...state.currentLevel, layers: [...state.currentLevel.layers, layer] }
        : null,
    }));
    return layer;
  },
  renameLayer: async (id, name) => {
    const updated = await api.updateLayer(id, { name });
    set((state) => ({
      currentLevel: state.currentLevel ? patchLayer(state.currentLevel, updated) : null,
    }));
  },
  updateLayerProps: async (id, data) => {
    const updated = await api.updateLayer(id, data);
    set((state) => ({
      currentLevel: state.currentLevel ? patchLayer(state.currentLevel, updated) : null,
    }));
  },
  reorderLayers: async (layerIds) => {
    const level = get().currentLevel;
    if (!level) return;
    const layers = await api.reorderLayers(level.id, layerIds);
    set((state) => ({
      currentLevel: state.currentLevel ? { ...state.currentLevel, layers } : null,
    }));
  },
  deleteLayer: async (id) => {
    const level = get().currentLevel;
    if (!level) return;
    await api.deleteLayer(id);
    set((state) => ({
      currentLevel: state.currentLevel
        ? { ...state.currentLevel, layers: state.currentLevel.layers.filter((l: Layer) => l.id !== id) }
        : null,
    }));
  },
}));
