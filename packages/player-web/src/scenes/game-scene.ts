import * as Phaser from 'phaser';
import { fetchLevel, tileImageUrl, type LevelWithRelations } from '../api.js';
import { CharacterBinding } from './character-binding.js';

export class GameScene extends Phaser.Scene {
  private levelId: string;
  private level?: LevelWithRelations;
  private bgLayer?: Phaser.GameObjects.Container;
  private gameLayer?: Phaser.GameObjects.Container;
  private fgLayer?: Phaser.GameObjects.Container;
  character?: CharacterBinding;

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

    const walls = this.physics.add.staticGroup();
    const hazards = this.physics.add.staticGroup();
    const exits = this.physics.add.staticGroup();
    for (const cs of this.level.collisionShapes) {
      const verts = cs.vertices as [number, number][];
      const xs = verts.map((v) => v[0]);
      const ys = verts.map((v) => v[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      const w = Math.max(1, maxX - minX);
      const h = Math.max(1, maxY - minY);
      const cx = minX + w / 2, cy = minY + h / 2;
      const rect = this.add.rectangle(cx, cy, w, h, 0, 0);
      const target = cs.type === 'WALL' ? walls : cs.type === 'EXIT' ? exits : hazards;
      this.physics.add.existing(rect, true);
      target.add(rect);
    }

    this.character = new CharacterBinding(this, this.level.spawnX, this.level.spawnY);

    this.physics.add.collider(this.character.body, walls);
    this.physics.add.overlap(this.character.body, hazards, () => {
      if (this.character && this.character.state.status === 'alive') {
        this.character.markDead();
        this.time.delayedCall(500, () => this.character?.respawn());
      }
    });
    this.physics.add.overlap(this.character.body, exits, () => {
      if (this.character && this.character.state.status === 'alive') {
        this.character.markWon();
        this.showWinModal();
      }
    });

    this.cameras.main.startFollow(this.character.body, true, 0.1, 0.1);

    const msg = document.getElementById('message');
    if (msg) msg.textContent = `${this.level.name} — Arrows/WASD to move, Space to jump, R to restart`;
  }

  update(_t: number, dt: number) {
    if (this.character) this.character.update(dt / 1000);
  }

  private showWinModal() {
    const modal = document.getElementById('modal');
    const title = document.getElementById('modal-title');
    const replay = document.getElementById('btn-replay');
    const edit = document.getElementById('btn-edit');
    if (!modal || !title || !replay || !edit) return;

    title.textContent = 'You win!';
    modal.classList.add('show');

    const onReplay = () => {
      modal.classList.remove('show');
      replay.removeEventListener('click', onReplay);
      edit.removeEventListener('click', onEdit);
      this.character?.respawn();
    };
    const onEdit = () => {
      modal.classList.remove('show');
      replay.removeEventListener('click', onReplay);
      edit.removeEventListener('click', onEdit);
      window.location.reload();
    };
    replay.addEventListener('click', onReplay);
    edit.addEventListener('click', onEdit);
  }
}
