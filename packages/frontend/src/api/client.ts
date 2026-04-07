const BASE = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`API ${res.status}: ${error}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  // Projects
  listProjects: () => request<any[]>('/projects'),
  createProject: (data: { name: string; stylePrompt: string }) =>
    request<any>('/projects', { method: 'POST', body: JSON.stringify(data) }),
  updateProject: (id: string, data: { name?: string; stylePrompt?: string }) =>
    request<any>(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  // Levels
  listLevels: (projectId: string) => request<any[]>(`/projects/${projectId}/levels`),
  createLevel: (projectId: string, data: { name: string }) =>
    request<any>(`/projects/${projectId}/levels`, { method: 'POST', body: JSON.stringify(data) }),

  // Tiles
  listTiles: (levelId: string, viewport?: { x1: number; y1: number; x2: number; y2: number }) => {
    const qs = viewport ? `?viewport=${viewport.x1},${viewport.y1},${viewport.x2},${viewport.y2}` : '';
    return request<any[]>(`/levels/${levelId}/tiles${qs}`);
  },
  getTileImageUrl: (tileId: string) => `${BASE}/tiles/${tileId}/image`,
  deleteTile: (id: string) => request<void>(`/tiles/${id}`, { method: 'DELETE' }),

  // Collisions
  listCollisions: (levelId: string, viewport?: { x1: number; y1: number; x2: number; y2: number }) => {
    const qs = viewport ? `?viewport=${viewport.x1},${viewport.y1},${viewport.x2},${viewport.y2}` : '';
    return request<any[]>(`/levels/${levelId}/collisions${qs}`);
  },
  createCollision: (levelId: string, data: { type: string; vertices: [number, number][] }) =>
    request<any>(`/levels/${levelId}/collisions`, { method: 'POST', body: JSON.stringify(data) }),
  updateCollision: (id: string, data: { type?: string; vertices?: [number, number][] }) =>
    request<any>(`/collisions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteCollision: (id: string) => request<void>(`/collisions/${id}`, { method: 'DELETE' }),

  // AI Generation
  processPrompt: (data: { userDescription: string; colorMap: Record<string, string>; stylePrompt: string }) =>
    request<{ processedPrompt: string }>('/generate/prompt', { method: 'POST', body: JSON.stringify(data) }),
  generateImage: (data: {
    levelId: string; x: number; y: number; width: number; height: number;
    prompt: string; sketchImage?: string; aspectRatio: string; imageSize: string;
  }) =>
    request<{ tileId: string; imageUrl: string }>('/generate/image', { method: 'POST', body: JSON.stringify(data) }),
};
