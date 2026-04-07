export interface Tile {
  id: string;
  levelId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  imageKey: string;
  prompt: string;
  zIndex: number;
  createdAt: Date;
}
