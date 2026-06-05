import * as Phaser from 'phaser';
import { GameScene } from './scenes/game-scene.js';
import { fetchLevel } from './api.js';
import './player.css';

const params = new URLSearchParams(window.location.search);
const levelId = params.get('levelId');

const msg = document.getElementById('message');

function showCenterMessage(text: string, isError = false) {
  if (!msg) return;
  msg.textContent = text;
  msg.classList.add('center');
  msg.classList.toggle('error', isError);
}

function clearCenterMessage() {
  if (!msg) return;
  msg.classList.remove('center', 'error');
}

async function start(id: string) {
  showCenterMessage(`Loading level...`);
  let level;
  try {
    level = await fetchLevel(id);
  } catch (e) {
    showCenterMessage(`Failed to load level. ${(e as Error).message}`, true);
    return;
  }
  clearCenterMessage();
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'app',
    backgroundColor: '#131a23',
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
  showCenterMessage('Add ?levelId=<id> to the URL to start playing.', true);
} else {
  start(levelId);
}
