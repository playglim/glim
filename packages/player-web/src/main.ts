import * as Phaser from 'phaser';
import { GameScene } from './scenes/game-scene.js';

const params = new URLSearchParams(window.location.search);
const levelId = params.get('levelId');

const msg = document.getElementById('message');

if (!levelId) {
  if (msg) msg.textContent = 'Add ?levelId=<id> to the URL.';
} else {
  if (msg) msg.textContent = `Loading level ${levelId}...`;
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
    scene: new GameScene(levelId),
  });
}
