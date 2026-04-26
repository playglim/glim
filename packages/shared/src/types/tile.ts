export type TileLayer = 'BACKGROUND' | 'GAME' | 'FOREGROUND';

export interface Tile {
  id: string;
  levelId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  imageKey: string;
  prompt: string;
  layer: TileLayer;
  zIndex: number;
  createdAt: Date;
}
