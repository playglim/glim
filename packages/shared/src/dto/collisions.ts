import type { CollisionType } from '../types/collision-shape.js';

export interface CreateCollisionDto {
  type: CollisionType;
  vertices: [number, number][];
  metadata?: Record<string, unknown>;
}

export interface UpdateCollisionDto {
  type?: CollisionType;
  vertices?: [number, number][];
  metadata?: Record<string, unknown>;
}
