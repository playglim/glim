import type { SceneMode } from '@playglim/shared';

const BASE = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { ...options?.headers as Record<string, string> };
  if (options?.body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`API ${res.status}: ${error}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  // Levels
  listLevels: () => request<any[]>('/levels'),
  getLevel: (id: string) => request<any>(`/levels/${id}`),
  createLevel: (data: { name: string; stylePrompt?: string; themePrompt?: string }) =>
    request<any>('/levels', { method: 'POST', body: JSON.stringify(data) }),
  updateLevel: (id: string, data: {
    name?: string; stylePrompt?: string; themePrompt?: string;
    authorName?: string; spawnX?: number; spawnY?: number; spawnLayerId?: string;
  }) =>
    request<any>(`/levels/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  exportLevelUrl: (id: string) => `${BASE}/levels/${id}/export`,

  // Layers
  createLayer: (levelId: string, data: { name: string }) =>
    request<any>(`/levels/${levelId}/layers`, { method: 'POST', body: JSON.stringify(data) }),
  updateLayer: (id: string, data: { name?: string; opacity?: number; parallax?: number }) =>
    request<any>(`/layers/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  reorderLayers: (levelId: string, layerIds: string[]) =>
    request<any[]>(`/levels/${levelId}/layers/reorder`, { method: 'POST', body: JSON.stringify({ layerIds }) }),
  deleteLayer: (id: string) => request<void>(`/layers/${id}`, { method: 'DELETE' }),
  getLayerStats: (id: string) =>
    request<{ tiles: number; collisions: number }>(`/layers/${id}/stats`),
  importLevelFromUrl: (url: string) =>
    request<{ levelId: string }>('/levels/import-url', {
      method: 'POST', body: JSON.stringify({ url }),
    }),
  fetchDemoIndex: async (indexUrl: string): Promise<{
    version: number;
    demos: Array<{
      id: string; name: string; author: string;
      description: string; url: string;
    }>;
  }> => {
    const res = await fetch(indexUrl);
    if (!res.ok) throw new Error(`Failed to load demo index: HTTP ${res.status}`);
    return res.json();
  },
  deleteLevel: (id: string) => request<void>(`/levels/${id}`, { method: 'DELETE' }),

  // Tiles
  listTiles: (levelId: string, viewport?: { x1: number; y1: number; x2: number; y2: number }) => {
    const qs = viewport ? `?viewport=${viewport.x1},${viewport.y1},${viewport.x2},${viewport.y2}` : '';
    return request<any[]>(`/levels/${levelId}/tiles${qs}`);
  },
  getTileImageUrl: (tileId: string) => `${BASE}/tiles/${tileId}/image.png`,
  deleteTile: (id: string) => request<void>(`/tiles/${id}`, { method: 'DELETE' }),

  // Collisions
  listCollisions: (levelId: string, viewport?: { x1: number; y1: number; x2: number; y2: number }) => {
    const qs = viewport ? `?viewport=${viewport.x1},${viewport.y1},${viewport.x2},${viewport.y2}` : '';
    return request<any[]>(`/levels/${levelId}/collisions${qs}`);
  },
  createCollision: (levelId: string, data: { type: string; vertices: [number, number][]; layerId: string }) =>
    request<any>(`/levels/${levelId}/collisions`, { method: 'POST', body: JSON.stringify(data) }),
  updateCollision: (id: string, data: { type?: string; vertices?: [number, number][] }) =>
    request<any>(`/collisions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteCollision: (id: string) => request<void>(`/collisions/${id}`, { method: 'DELETE' }),

  // AI Generation
  processPrompt: (data: {
    userDescription: string; colorMap: Record<string, string>;
    stylePrompt: string; themePrompt: string; sceneMode: SceneMode;
  }) =>
    request<{ processedPrompt: string }>('/generate/prompt', { method: 'POST', body: JSON.stringify(data) }),
  generateImage: (data: {
    levelId: string; x: number; y: number; width: number; height: number;
    prompt: string; sketchImage?: string; outputSize: string;
    layerId: string;
  }) =>
    request<{ tileId: string; imageUrl: string }>('/generate/image', { method: 'POST', body: JSON.stringify(data) }),
  previewFinalPrompt: (data: {
    levelId: string; x: number; y: number; width: number; height: number;
    prompt: string; outputSize: string;
  }) =>
    request<{ finalPrompt: string; overlappingTiles: number; outputSize: string }>(
      '/generate/final-prompt', { method: 'POST', body: JSON.stringify(data) },
    ),

  generatePreview: async (data: {
    levelId: string; x: number; y: number; width: number; height: number;
    sketchImage?: string;
  }): Promise<string> => {
    const res = await fetch(`${BASE}/generate/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  // Settings
  getProviders: () =>
    request<Array<{
      id: string; label: string; kinds: ('text' | 'image')[];
      models: Array<{ id: string; label: string; kind: 'text' | 'image'; isDefault?: boolean }>;
      supportedOutputSizes: string[];
    }>>('/settings/ai/providers'),
  getSettings: () =>
    request<{
      active: {
        text: { providerId: string; model: string } | null;
        image: { providerId: string; model: string } | null;
      };
      credentials: Array<{ providerId: string; configured: boolean }>;
    }>('/settings/ai'),
  saveCredential: (providerId: string, apiKey: string) =>
    request<void>(`/settings/ai/credentials/${providerId}`, {
      method: 'PUT',
      body: JSON.stringify({ apiKey }),
    }),
  deleteCredential: (providerId: string) =>
    request<void>(`/settings/ai/credentials/${providerId}`, { method: 'DELETE' }),
  setActive: (payload: {
    text?: { providerId: string; model: string } | null;
    image?: { providerId: string; model: string } | null;
  }) =>
    request<void>('/settings/ai/active', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
