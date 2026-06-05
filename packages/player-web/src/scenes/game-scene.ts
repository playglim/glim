import * as Phaser from 'phaser';
import { tileImageUrl, type LevelWithRelations } from '../api.js';
import { CharacterBinding } from './character-binding.js';
import { MultiplayerBinding, type RemotePlayerSnapshot } from './multiplayer-binding.js';

const GHOST_COLOR = 0x3b7ddd; // var(--workshop-blue)
const GHOST_ALPHA = 0.35;
const GHOST_LABEL_COLOR = '#e2e8f0'; // var(--text-primary)

export class GameScene extends Phaser.Scene {
  private levelId: string;
  private level: LevelWithRelations;
  private bgLayer?: Phaser.GameObjects.Container;
  private gameLayer?: Phaser.GameObjects.Container;
  private fgLayer?: Phaser.GameObjects.Container;
  character?: CharacterBinding;
  private multiplayer?: MultiplayerBinding;
  private remoteGhosts = new Map<string, { rect: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }>();

  constructor(level: LevelWithRelations) {
    super('GameScene');
    this.levelId = level.id;
    this.level = level;
  }

  preload() {
    for (const tile of this.level.tiles) {
      this.load.image(`tile-${tile.id}`, tileImageUrl(tile.id));
    }
  }

  create() {
    document.title = `${this.level.name} · Glim`;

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

    this.multiplayer = new MultiplayerBinding();
    this.multiplayer.onAdd = (snap) => this.spawnGhost(snap);
    this.multiplayer.onChange = (snap) => this.updateGhost(snap);
    this.multiplayer.onRemove = (sessionId) => this.removeGhost(sessionId);
    this.multiplayer.connect(this.levelId, 'Anonymous').catch((e) => {
      console.warn('Multiplayer connection failed:', e);
    });

    const msg = document.getElementById('message');
    if (msg) msg.textContent = 'Move: arrows or WASD. Jump: space. Restart: R.';
  }

  update(_t: number, dt: number) {
    if (this.character) this.character.update(dt / 1000);
    if (this.multiplayer && this.character) {
      this.multiplayer.sendPosition(this.character.body.x, this.character.body.y);
    }
  }

  private spawnGhost(snap: RemotePlayerSnapshot): void {
    const rect = this.add.rectangle(snap.x, snap.y, 32, 64, GHOST_COLOR, GHOST_ALPHA);
    const label = this.add.text(snap.x, snap.y - 50, snap.name, {
      fontFamily: 'system-ui',
      fontSize: '12px',
      color: GHOST_LABEL_COLOR,
      stroke: '#19222c',
      strokeThickness: 3,
    }).setOrigin(0.5, 1);
    this.remoteGhosts.set(snap.sessionId, { rect, label });
  }

  private updateGhost(snap: RemotePlayerSnapshot): void {
    const ghost = this.remoteGhosts.get(snap.sessionId);
    if (!ghost) return;
    ghost.rect.setPosition(snap.x, snap.y);
    ghost.label.setPosition(snap.x, snap.y - 50);
    ghost.label.setText(snap.name);
  }

  private removeGhost(sessionId: string): void {
    const ghost = this.remoteGhosts.get(sessionId);
    if (!ghost) return;
    ghost.rect.destroy();
    ghost.label.destroy();
    this.remoteGhosts.delete(sessionId);
  }

  private showWinModal() {
    const modal = document.getElementById('modal');
    const title = document.getElementById('modal-title');
    const subtitle = document.getElementById('modal-subtitle');
    const replay = document.getElementById('btn-replay');
    const edit = document.getElementById('btn-edit');
    if (!modal || !title || !subtitle || !replay || !edit) return;

    title.textContent = 'You won!';
    const author = this.level.authorName?.trim();
    subtitle.textContent = author && author !== 'anonymous'
      ? `${this.level.name}, by ${author}.`
      : this.level.name;

    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');

    const close = () => {
      modal.classList.remove('show');
      modal.setAttribute('aria-hidden', 'true');
      replay.removeEventListener('click', onReplay);
      edit.removeEventListener('click', onEdit);
      document.removeEventListener('keydown', onKey);
    };
    const onReplay = () => {
      close();
      this.character?.respawn();
    };
    const onEdit = () => {
      close();
      window.location.reload();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        onReplay();
      }
    };

    replay.addEventListener('click', onReplay);
    edit.addEventListener('click', onEdit);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => (replay as HTMLButtonElement).focus());
  }
}
