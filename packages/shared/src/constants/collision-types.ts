import type { CollisionType } from '../types/collision-shape.js';

export const COLLISION_DISPLAY: Record<CollisionType, { color: number; label: string }> = {
  WALL: { color: 0x22c55e, label: 'Wall' },
  HAZARD: { color: 0xef4444, label: 'Hazard' },
  WATER: { color: 0x3b82f6, label: 'Water' },
  EXIT: { color: 0xfacc15, label: 'Exit' },
};
