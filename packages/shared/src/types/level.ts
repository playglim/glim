export interface Level {
  id: string;
  name: string;
  authorName: string;
  stylePrompt: string;
  themePrompt: string;
  spawnX: number;
  spawnY: number;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
