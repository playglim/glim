import * as Phaser from 'phaser';
import { GameScene } from './scenes/game-scene.js';
import { fetchLevel } from './api.js';

const params = new URLSearchParams(window.location.search);
const levelId = params.get('levelId');

const msg = document.getElementById('message');

async function start(id: string) {
  if (msg) msg.textContent = `Loading level ${id}...`;
  let level;
  try {
    level = await fetchLevel(id);
  } catch (e) {
    if (msg) msg.textContent = `Failed to load level: ${(e as Error).message}`;
    return;
  }
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'app',
    backgroundColor: '#1a1a2e',
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: '100%',
      height: '100%',
    },
    physics: {
      default: 'arcade',
      arcade: { gravity: { x: 0, y: 0 }, debug: false },
    },
    scene: new GameScene(level),
  });
}

if (!levelId) {
  if (msg) msg.textContent = 'Add ?levelId=<id> to the URL.';
} else {
  start(levelId);
}
