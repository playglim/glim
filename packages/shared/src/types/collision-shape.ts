export type CollisionType = 'WALL' | 'HAZARD' | 'WATER';

export interface CollisionShape {
  id: string;
  levelId: string;
  type: CollisionType;
  vertices: [number, number][];
  metadata: Record<string, unknown>;
}
