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

  fetchAll: () => Promise<void>;
  saveCredential: (providerId: string, apiKey: string) => Promise<void>;
  removeCredential: (providerId: string) => Promise<void>;
  setActive: (kind: 'text' | 'image', providerId: string, model: string) => Promise<void>;
  isReadyToGenerate: () => boolean;
}

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  modalOpen: false,
  openModal: () => set({ modalOpen: true }),
  closeModal: () => set({ modalOpen: false }),
  providers: [],
  credentials: {},
  active: { text: null, image: null },
  loaded: false,

  fetchAll: async () => {
    const [providers, settings] = await Promise.all([api.getProviders(), api.getSettings()]);
    const credentials = Object.fromEntries(
      settings.credentials.map((c) => [c.providerId, c.configured]),
    );
    set({ providers, credentials, active: settings.active, loaded: true });
  },

  saveCredential: async (providerId, apiKey) => {
    await api.saveCredential(providerId, apiKey);
    set((s) => ({ credentials: { ...s.credentials, [providerId]: true } }));
  },

  removeCredential: async (providerId) => {
    await api.deleteCredential(providerId);
    set((s) => ({ credentials: { ...s.credentials, [providerId]: false } }));
  },

  setActive: async (kind, providerId, model) => {
    await api.setActive({ [kind]: { providerId, model } });
    set((s) => ({ active: { ...s.active, [kind]: { providerId, model } } }));
  },

  isReadyToGenerate: () => {
    const { active, credentials } = get();
    if (!active.text || !active.image) return false;
    if (!credentials[active.text.providerId]) return false;
    if (!credentials[active.image.providerId]) return false;
    return true;
  },
}));
