import type { Layer, Level, Tile, CollisionShape } from '@playglim/shared';

export interface LevelWithRelations extends Level {
  layers: Layer[];
  tiles: Tile[];
  collisionShapes: CollisionShape[];
}

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export async function fetchLevel(id: string): Promise<LevelWithRelations> {
  const res = await fetch(`${API_BASE}/api/levels/${id}`);
  if (!res.ok) throw new Error(`Failed to load level: HTTP ${res.status}`);
  return res.json();
}

export function tileImageUrl(tileId: string): string {
  return `${API_BASE}/api/tiles/${tileId}/image.png`;
}
