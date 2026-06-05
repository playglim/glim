import { create } from 'zustand';
import { api } from '../api/client.js';

export interface ProviderMetadata {
  id: string;
  label: string;
  kinds: ('text' | 'image')[];
  models: Array<{ id: string; label: string; kind: 'text' | 'image'; isDefault?: boolean }>;
  supportedOutputSizes: string[];
}

interface ActiveSelection {
  providerId: string;
  model: string;
}

interface SettingsState {
  modalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
  providers: ProviderMetadata[];
  credentials: Record<string, boolean>;
  active: {
    text: ActiveSelection | null;
    image: ActiveSelection | null;
  };
  loaded: boolean;
  error: string | null;

  fetchAll: () => Promise<void>;
  saveCredential: (providerId: string, apiKey: string) => Promise<void>;
  removeCredential: (providerId: string) => Promise<void>;
  setActive: (kind: 'text' | 'image', providerId: string, model: string) => Promise<void>;
  clearError: () => void;
  isReadyToGenerate: () => boolean;
}

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  modalOpen: false,
  openModal: () => set({ modalOpen: true, error: null }),
  closeModal: () => set({ modalOpen: false, error: null }),
  providers: [],
  credentials: {},
  active: { text: null, image: null },
  loaded: false,
  error: null,

  fetchAll: async () => {
    try {
      const [providers, settings] = await Promise.all([api.getProviders(), api.getSettings()]);
      const credentials = Object.fromEntries(
        settings.credentials.map((c) => [c.providerId, c.configured]),
      );
      set({ providers, credentials, active: settings.active, loaded: true, error: null });
    } catch (e) {
      set({ error: `Could not load settings. ${(e as Error).message}` });
    }
  },

  saveCredential: async (providerId, apiKey) => {
    try {
      await api.saveCredential(providerId, apiKey);
      set((s) => ({ credentials: { ...s.credentials, [providerId]: true }, error: null }));
    } catch (e) {
      const msg = `Could not save key. ${(e as Error).message}`;
      set({ error: msg });
      throw new Error(msg);
    }
  },

  removeCredential: async (providerId) => {
    try {
      await api.deleteCredential(providerId);
      set((s) => ({ credentials: { ...s.credentials, [providerId]: false }, error: null }));
    } catch (e) {
      const msg = `Could not remove key. ${(e as Error).message}`;
      set({ error: msg });
      throw new Error(msg);
    }
  },

  setActive: async (kind, providerId, model) => {
    try {
      await api.setActive({ [kind]: { providerId, model } });
      set((s) => ({ active: { ...s.active, [kind]: { providerId, model } }, error: null }));
    } catch (e) {
      set({ error: `Could not update active provider. ${(e as Error).message}` });
    }
  },

  clearError: () => set({ error: null }),

  isReadyToGenerate: () => {
    const { active, credentials } = get();
    if (!active.text || !active.image) return false;
    if (!credentials[active.text.providerId]) return false;
    if (!credentials[active.image.providerId]) return false;
    return true;
  },
}));
