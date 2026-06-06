export type CollisionType = 'WALL' | 'HAZARD' | 'WATER' | 'EXIT';

export interface CollisionShape {
  id: string;
  levelId: string;
  layerId: string;
  type: CollisionType;
  vertices: [number, number][];
  metadata: Record<string, unknown>;
}
