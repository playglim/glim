import { create } from 'zustand';

interface UiState {
  showDemos: boolean;
  showNewLevel: boolean;
  showImportUrl: boolean;
  toast: { id: number; message: string } | null;
  setShowDemos: (open: boolean) => void;
  setShowNewLevel: (open: boolean) => void;
  setShowImportUrl: (open: boolean) => void;
  closeAllOverlays: () => void;
  showToast: (message: string) => void;
  dismissToast: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastIdCounter = 0;

export const useUiStore = create<UiState>()((set) => ({
  showDemos: false,
  showNewLevel: false,
  showImportUrl: false,
  toast: null,
  setShowDemos: (showDemos) => set({ showDemos }),
  setShowNewLevel: (showNewLevel) => set({ showNewLevel }),
  setShowImportUrl: (showImportUrl) => set({ showImportUrl }),
  closeAllOverlays: () => set({ showDemos: false, showNewLevel: false, showImportUrl: false }),
  showToast: (message) => {
    if (toastTimer) clearTimeout(toastTimer);
    const id = ++toastIdCounter;
    set({ toast: { id, message } });
    toastTimer = setTimeout(() => {
      set((state) => (state.toast?.id === id ? { toast: null } : state));
    }, 4000);
  },
  dismissToast: () => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ toast: null });
  },
}));
