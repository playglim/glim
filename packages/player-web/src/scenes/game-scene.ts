import * as Phaser from 'phaser';
import { fetchLevel, tileImageUrl, type LevelWithRelations } from '../api.js';

export class GameScene extends Phaser.Scene {
  private levelId: string;
  private level?: LevelWithRelations;
  private bgLayer?: Phaser.GameObjects.Container;
  private gameLayer?: Phaser.GameObjects.Container;
  private fgLayer?: Phaser.GameObjects.Container;

  constructor(levelId: string) {
    super('GameScene');
    this.levelId = levelId;
  }

  async preload() {
    this.level = await fetchLevel(this.levelId);
    for (const tile of this.level.tiles) {
      this.load.image(`tile-${tile.id}`, tileImageUrl(tile.id));
    }
    return new Promise<void>((resolve) => {
      this.load.once('complete', () => resolve());
      this.load.start();
    });
  }

  create() {
    if (!this.level) return;
    this.bgLayer = this.add.container(0, 0);
    this.gameLayer = this.add.container(0, 0);
    this.fgLayer = this.add.container(0, 0);

    for (const tile of this.level.tiles) {
      const img = this.add.image(
        tile.x + tile.width / 2,
        tile.y + tile.height / 2,
        `tile-${tile.id}`,
      ).setDisplaySize(tile.width, tile.height);

      const layer = tile.layer === 'BACKGROUND' ? this.bgLayer
        : tile.layer === 'FOREGROUND' ? this.fgLayer
        : this.gameLayer;
      layer.add(img);
    }

    this.cameras.main.centerOn(this.level.spawnX, this.level.spawnY);

    const msg = document.getElementById('message');
    if (msg) msg.textContent = `Loaded ${this.level.name} — ${this.level.tiles.length} tiles`;
  }
}
