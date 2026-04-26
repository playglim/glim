import * as Phaser from 'phaser';
import {
  spawn, tick, die, win,
  type CharacterState,
  type CharacterInput,
} from '@playglim/game-core';

const CHAR_W = 32;
const CHAR_H = 64;
const CHAR_COLOR = 0xfacc15;

export class CharacterBinding {
  state: CharacterState;
  body: Phaser.GameObjects.Rectangle & { body: Phaser.Physics.Arcade.Body };
  cursors: Phaser.Types.Input.Keyboard.CursorKeys;
  wasd: { W: Phaser.Input.Keyboard.Key; A: Phaser.Input.Keyboard.Key;
          S: Phaser.Input.Keyboard.Key; D: Phaser.Input.Keyboard.Key };
  spaceKey: Phaser.Input.Keyboard.Key;
  rKey: Phaser.Input.Keyboard.Key;
  initialSpawn: { x: number; y: number };

  constructor(scene: Phaser.Scene, spawnX: number, spawnY: number) {
    this.initialSpawn = { x: spawnX, y: spawnY };
    this.state = spawn(spawnX, spawnY);
    this.body = scene.add.rectangle(spawnX, spawnY, CHAR_W, CHAR_H, CHAR_COLOR) as
      Phaser.GameObjects.Rectangle & { body: Phaser.Physics.Arcade.Body };
    scene.physics.add.existing(this.body);
    this.body.body.setCollideWorldBounds(false);

    this.cursors = scene.input.keyboard!.createCursorKeys();
    this.wasd = scene.input.keyboard!.addKeys('W,A,S,D') as typeof this.wasd;
    this.spaceKey = scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.rKey = scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.R);
  }

  update(dt: number) {
    if (Phaser.Input.Keyboard.JustDown(this.rKey)) {
      this.respawn();
      return;
    }

    if (this.state.status !== 'alive') return;

    const input: CharacterInput = {
      left: this.cursors.left.isDown || this.wasd.A.isDown,
      right: this.cursors.right.isDown || this.wasd.D.isDown,
      jumpPressed: Phaser.Input.Keyboard.JustDown(this.cursors.up)
                || Phaser.Input.Keyboard.JustDown(this.wasd.W)
                || Phaser.Input.Keyboard.JustDown(this.spaceKey),
    };

    this.state = {
      ...this.state,
      x: this.body.x,
      y: this.body.y,
      onGround: this.body.body.blocked.down || this.body.body.touching.down,
    };

    this.state = tick(this.state, input, dt);

    this.body.body.setVelocity(this.state.vx, this.state.vy);
  }

  respawn() {
    this.state = spawn(this.initialSpawn.x, this.initialSpawn.y);
    this.body.setPosition(this.initialSpawn.x, this.initialSpawn.y);
    this.body.body.setVelocity(0, 0);
  }

  markDead() {
    this.state = die(this.state);
    this.body.body.setVelocity(0, 0);
  }

  markWon() {
    this.state = win(this.state);
    this.body.body.setVelocity(0, 0);
  }
}
