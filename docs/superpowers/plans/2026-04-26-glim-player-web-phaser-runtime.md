# Glim Player-Web Phaser Runtime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Stand up the first playable Glim build. Open `http://localhost:5174/?levelId=<id>` in a browser, see a level rendered with three depth layers (BG / GAME / FG), control a placeholder character with arrow keys / WASD / Space, walk and jump around, die when touching a HAZARD shape (instant restart), and trigger a win modal when entering an EXIT shape.

**Architecture:** Two new server endpoints expose level data and per-tile image bytes (`GET /api/levels/:id` and `GET /api/tiles/:id/image`). Game logic lives in `@playglim/game-core` (character controller, win/lose state) — framework-agnostic so it can be unit-tested in node and reused server-side later. The browser app `player-web` uses **Phaser 4** with the built-in Arcade Physics plugin. Collision shapes (polygons) are reduced to their bounding rectangles for MVP — accurate enough for the rectangular shapes most editors will produce; polygon-precise collision is roadmap.

**Tech Stack:** Phaser 4, TypeScript 5.7, Vite 6, Fastify 5, Vitest 3, @playglim/shared.

**Source spec:** `docs/superpowers/specs/2026-04-26-glim-oss-relaunch-design.md` (sections "Player runtime (player-web) MVP", "Server (server) MVP additions" — the level + tile image endpoints).

---

## Pre-flight notes

- The Glim docker stack must be up.
- Plans #1–#3 already finished: monorepo refactor, schema evolution, bundle format. Plan #4 builds on all of them.
- The user works directly on `main`. No worktree.
- Visual smoke testing happens at the end and requires an actual browser session — the implementer cannot verify gameplay automatically; they verify that the static assets load and console has no errors, then hand off the visual check to the user.

---

## Task 1: Pre-flight + add Phaser and shared deps to player-web

**Files:**
- Modify: `packages/player-web/package.json`

- [ ] **Step 1: Verify clean tree, docker, baseline tests**

```bash
git status --short
docker compose ps
pnpm test 2>&1 | grep -E "Tests|Test Files"
git log -1 --oneline
```

Expected: clean tree, postgres+minio healthy, 4+54 tests pass, capture baseline commit.

- [ ] **Step 2: Add Phaser 4 + workspace deps to player-web**

```bash
pnpm --filter @playglim/player-web add phaser
pnpm --filter @playglim/player-web add @playglim/shared@workspace:*
pnpm --filter @playglim/player-web add @playglim/game-core@workspace:*
```

Verify they appear in `packages/player-web/package.json`.

- [ ] **Step 3: Verify the package still builds**

```bash
pnpm --filter @playglim/player-web build
```

Expected: exit 0.

- [ ] **Step 4: Commit**

```bash
git add packages/player-web pnpm-lock.yaml
git commit -m "build(player-web): add phaser 4 and workspace deps"
```

ONE commit only.

---

## Task 2: Server endpoints — `GET /api/levels/:id` and `GET /api/tiles/:id/image`

**Files:**
- Modify: `packages/server/src/routes/levels.ts`
- Modify: `packages/server/src/routes/tiles.ts`
- Create: `packages/server/tests/routes/levels-get-one.test.ts`
- Create: `packages/server/tests/routes/tiles-image.test.ts`

The player needs JSON for the level structure and binary image bytes for each tile. Two thin REST endpoints that read from Prisma + MinIO respectively.

- [ ] **Step 1: Add `GET /api/levels/:id` to `levels.ts`**

Insert (above the `/api/levels/:id/export` route, below `app.get('/api/levels', ...)`):

```ts
app.get('/api/levels/:id', async (request, reply) => {
  const { id } = request.params as { id: string };
  const level = await prisma.level.findUnique({
    where: { id },
    include: {
      tiles: { orderBy: [{ layer: 'asc' }, { zIndex: 'asc' }] },
      collisionShapes: true,
    },
  });
  if (!level) {
    return reply.code(404).send({ error: 'Level not found' });
  }
  return level;
});
```

- [ ] **Step 2: Add `GET /api/tiles/:id/image` to `tiles.ts`**

Read `packages/server/src/routes/tiles.ts` first to see the existing pattern; insert a new route that:

```ts
app.get('/api/tiles/:id/image', async (request, reply) => {
  const { id } = request.params as { id: string };
  const tile = await prisma.tile.findUnique({ where: { id } });
  if (!tile) {
    return reply.code(404).send({ error: 'Tile not found' });
  }
  const bytes = await app.storage.download(tile.imageKey);
  return reply
    .header('Content-Type', 'image/webp')
    .header('Cache-Control', 'public, max-age=31536000, immutable')
    .send(bytes);
});
```

(Tile content-addressable: same imageKey → same bytes forever. Long max-age cache header. WebP is the assumed extension; if existing generated tiles use PNG, change to `image/png`. Verify by checking what mime type existing AI-generated tiles produce.)

- [ ] **Step 3: Write tests for both endpoints**

`packages/server/tests/routes/levels-get-one.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { levelRoutes } from '../../src/routes/levels.js';

const prisma = new PrismaClient();

describe('GET /api/levels/:id', () => {
  const app = Fastify();
  app.decorate('prisma', prisma);
  app.register(levelRoutes);
  beforeAll(async () => { await app.ready(); });
  beforeEach(async () => {
    await prisma.tile.deleteMany();
    await prisma.collisionShape.deleteMany();
    await prisma.level.deleteMany();
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it('returns level with tiles ordered by layer then zIndex', async () => {
    const level = await prisma.level.create({ data: { name: 'L', authorName: 'a' } });
    await prisma.tile.create({ data: { levelId: level.id, x: 0, y: 0, width: 1, height: 1,
      imageKey: 'k1', prompt: 'p', layer: 'GAME', zIndex: 1 } });
    await prisma.tile.create({ data: { levelId: level.id, x: 0, y: 0, width: 1, height: 1,
      imageKey: 'k2', prompt: 'p', layer: 'BACKGROUND', zIndex: 0 } });
    await prisma.collisionShape.create({ data: { levelId: level.id, type: 'WALL',
      vertices: [[0,0],[1,0],[1,1]] } });

    const res = await app.inject({ method: 'GET', url: `/api/levels/${level.id}` });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.id).toBe(level.id);
    expect(body.tiles).toHaveLength(2);
    expect(body.tiles[0].layer).toBe('BACKGROUND');
    expect(body.tiles[1].layer).toBe('GAME');
    expect(body.collisionShapes).toHaveLength(1);
  });

  it('returns 404 for unknown id', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/levels/no-such-id' });
    expect(res.statusCode).toBe(404);
  });
});
```

`packages/server/tests/routes/tiles-image.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { tileRoutes } from '../../src/routes/tiles.js';
import type { StorageService } from '../../src/services/storage.service.js';

const prisma = new PrismaClient();

describe('GET /api/tiles/:id/image', () => {
  const app = Fastify();
  const assetStore = new Map<string, Buffer>();
  const storageStub = {
    download: async (key: string) => {
      const b = assetStore.get(key);
      if (!b) throw new Error('missing');
      return b;
    },
    upload: async (key: string, buffer: Buffer) => { assetStore.set(key, buffer); return key; },
    ensureBucket: async () => {},
    delete: async (key: string) => { assetStore.delete(key); },
  } as unknown as StorageService;

  app.decorate('prisma', prisma);
  app.decorate('storage', storageStub);
  app.register(tileRoutes);
  beforeAll(async () => { await app.ready(); });
  beforeEach(async () => {
    assetStore.clear();
    await prisma.tile.deleteMany();
    await prisma.level.deleteMany();
  });
  afterAll(async () => { await app.close(); await prisma.$disconnect(); });

  it('streams the tile image bytes', async () => {
    const level = await prisma.level.create({ data: { name: 'L', authorName: 'a' } });
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    assetStore.set('k', png);
    const tile = await prisma.tile.create({ data: { levelId: level.id, x: 0, y: 0, width: 1,
      height: 1, imageKey: 'k', prompt: 'p', layer: 'GAME', zIndex: 0 } });

    const res = await app.inject({ method: 'GET', url: `/api/tiles/${tile.id}/image` });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toContain('immutable');
    expect(res.rawPayload).toEqual(png);
  });

  it('returns 404 for unknown tile', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/tiles/no-such-id/image' });
    expect(res.statusCode).toBe(404);
  });
});
```

- [ ] **Step 4: Run server tests**

```bash
pnpm --filter @playglim/server test
```

Expected: previous 54 tests still pass plus 4 new = 58.

- [ ] **Step 5: Commit**

```bash
git add packages/server
git commit -m "feat(server): add GET /api/levels/:id and GET /api/tiles/:id/image endpoints"
```

---

## Task 3: `@playglim/game-core` — character controller and win/lose state

**Files:**
- Create: `packages/game-core/src/character.ts`
- Create: `packages/game-core/src/character.test.ts`
- Modify: `packages/game-core/src/index.ts`
- Modify: `packages/game-core/package.json` (add vitest)

The character controller is a small pure module: takes input (left/right/jump) and produces position + state (idle/walking/jumping/dead/won). Phaser binds it to actual rendering and physics in Task 5.

- [ ] **Step 1: Create the character module**

```bash
cat > packages/game-core/src/character.ts <<'TS_EOF'
export interface CharacterState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  facing: 'left' | 'right';
  status: 'alive' | 'dead' | 'won';
}

export interface CharacterInput {
  left: boolean;
  right: boolean;
  jumpPressed: boolean;
}

export interface CharacterConfig {
  walkSpeed: number;       // px/s
  jumpVelocity: number;    // px/s, negative = up
  gravity: number;         // px/s^2
  maxFallSpeed: number;    // px/s
}

export const DEFAULT_CHARACTER_CONFIG: CharacterConfig = {
  walkSpeed: 200,
  jumpVelocity: -450,
  gravity: 1200,
  maxFallSpeed: 800,
};

export function spawn(x: number, y: number): CharacterState {
  return {
    x, y, vx: 0, vy: 0,
    onGround: false,
    facing: 'right',
    status: 'alive',
  };
}

/**
 * Advance one tick. dt is in seconds. Returns a new state — pure (no mutation).
 * Position update assumes the renderer/physics integration already resolved
 * collisions for the previous tick (i.e., x/y/onGround in `state` reflect
 * post-collision positions).
 */
export function tick(
  state: CharacterState,
  input: CharacterInput,
  dt: number,
  config: CharacterConfig = DEFAULT_CHARACTER_CONFIG,
): CharacterState {
  if (state.status !== 'alive') return state;

  let vx = 0;
  let facing = state.facing;
  if (input.left && !input.right) {
    vx = -config.walkSpeed;
    facing = 'left';
  } else if (input.right && !input.left) {
    vx = config.walkSpeed;
    facing = 'right';
  }

  let vy = state.vy + config.gravity * dt;
  if (vy > config.maxFallSpeed) vy = config.maxFallSpeed;

  if (input.jumpPressed && state.onGround) {
    vy = config.jumpVelocity;
  }

  return {
    ...state,
    x: state.x + vx * dt,
    y: state.y + vy * dt,
    vx,
    vy,
    facing,
  };
}

export function die(state: CharacterState): CharacterState {
  return { ...state, status: 'dead', vx: 0, vy: 0 };
}

export function win(state: CharacterState): CharacterState {
  return { ...state, status: 'won', vx: 0, vy: 0 };
}
TS_EOF
```

- [ ] **Step 2: Create unit tests**

```bash
cat > packages/game-core/src/character.test.ts <<'TS_EOF'
import { describe, it, expect } from 'vitest';
import { spawn, tick, die, win, DEFAULT_CHARACTER_CONFIG } from './character.js';

describe('character controller', () => {
  it('spawns alive at given coordinates, facing right', () => {
    const c = spawn(100, 200);
    expect(c.x).toBe(100);
    expect(c.y).toBe(200);
    expect(c.status).toBe('alive');
    expect(c.facing).toBe('right');
    expect(c.onGround).toBe(false);
  });

  it('moves right when right input held', () => {
    const c = { ...spawn(0, 0), onGround: true };
    const next = tick(c, { left: false, right: true, jumpPressed: false }, 0.1);
    expect(next.x).toBeCloseTo(20); // 200 px/s * 0.1
    expect(next.facing).toBe('right');
  });

  it('moves left when left input held', () => {
    const c = { ...spawn(0, 0), onGround: true };
    const next = tick(c, { left: true, right: false, jumpPressed: false }, 0.1);
    expect(next.x).toBeCloseTo(-20);
    expect(next.facing).toBe('left');
  });

  it('does not move when both left and right held', () => {
    const c = { ...spawn(0, 0), onGround: true };
    const next = tick(c, { left: true, right: true, jumpPressed: false }, 0.1);
    expect(next.x).toBe(0);
  });

  it('applies gravity each tick', () => {
    const c = { ...spawn(0, 0), vy: 0, onGround: false };
    const next = tick(c, { left: false, right: false, jumpPressed: false }, 0.1);
    expect(next.vy).toBeCloseTo(120); // gravity 1200 * 0.1
  });

  it('caps fall speed at maxFallSpeed', () => {
    const c = { ...spawn(0, 0), vy: 5000, onGround: false };
    const next = tick(c, { left: false, right: false, jumpPressed: false }, 0.001);
    expect(next.vy).toBe(DEFAULT_CHARACTER_CONFIG.maxFallSpeed);
  });

  it('jumps when jump pressed and on ground', () => {
    const c = { ...spawn(0, 0), onGround: true, vy: 0 };
    const next = tick(c, { left: false, right: false, jumpPressed: true }, 0.001);
    expect(next.vy).toBe(DEFAULT_CHARACTER_CONFIG.jumpVelocity);
  });

  it('cannot jump in mid-air', () => {
    const c = { ...spawn(0, 0), onGround: false, vy: 100 };
    const next = tick(c, { left: false, right: false, jumpPressed: true }, 0.001);
    expect(next.vy).not.toBe(DEFAULT_CHARACTER_CONFIG.jumpVelocity);
  });

  it('die freezes the character', () => {
    const c = { ...spawn(0, 0), vx: 100, vy: 50 };
    const dead = die(c);
    expect(dead.status).toBe('dead');
    expect(dead.vx).toBe(0);
    expect(dead.vy).toBe(0);

    const next = tick(dead, { left: true, right: false, jumpPressed: true }, 0.1);
    expect(next).toEqual(dead);
  });

  it('win freezes the character', () => {
    const c = { ...spawn(0, 0), vx: 50 };
    const won = win(c);
    expect(won.status).toBe('won');
    const next = tick(won, { left: true, right: false, jumpPressed: true }, 0.1);
    expect(next).toEqual(won);
  });
});
TS_EOF
```

- [ ] **Step 3: Update game-core index + add vitest**

Modify `packages/game-core/src/index.ts`:

```ts
export {
  spawn, tick, die, win,
  DEFAULT_CHARACTER_CONFIG,
} from './character.js';
export type {
  CharacterState, CharacterInput, CharacterConfig,
} from './character.js';
```

Add vitest:

```bash
pnpm --filter @playglim/game-core add -D vitest
```

Add `"test": "vitest run"` to game-core's package.json scripts.

- [ ] **Step 4: Run tests**

```bash
pnpm --filter @playglim/game-core test
pnpm test
```

Expected: 10 character tests pass; full suite 4 + 54 + 4 + 10 = 72.

(Actually previous suite was 4 + 54 = 58; this adds 10 → 68 total. The +4 in Task 2 brings it to 72. Adjust mental math accordingly.)

- [ ] **Step 5: Commit**

```bash
git add packages/game-core
git commit -m "feat(game-core): add character controller with walk, jump, gravity, die, win"
```

---

## Task 4: `player-web` — Phaser app + level loader

**Files:**
- Modify: `packages/player-web/index.html`
- Modify: `packages/player-web/src/main.ts`
- Create: `packages/player-web/src/api.ts`
- Create: `packages/player-web/src/scenes/game-scene.ts`

This task gets level data on screen. Character physics + input come in Task 5, win/lose UI in Task 6.

- [ ] **Step 1: Update `packages/player-web/index.html`**

Add a CSS reset + full-window canvas area:

```bash
cat > packages/player-web/index.html <<'HTML_EOF'
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Glim — Play</title>
    <style>
      html, body { margin: 0; padding: 0; height: 100%; background: #000; overflow: hidden; }
      #app { width: 100vw; height: 100vh; }
      #message { position: fixed; top: 20px; left: 20px; color: white;
                 font-family: system-ui; font-size: 14px; opacity: 0.7; }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <div id="message"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
HTML_EOF
```

- [ ] **Step 2: Create the API client at `packages/player-web/src/api.ts`**

Player calls server. The server URL comes from env / proxy. In dev we use Vite's dev server, which can proxy /api to the backend. Add a simple fetch wrapper:

```bash
cat > packages/player-web/src/api.ts <<'TS_EOF'
import type { Level, Tile, CollisionShape } from '@playglim/shared';

export interface LevelWithRelations extends Level {
  tiles: Tile[];
  collisionShapes: CollisionShape[];
}

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

export async function fetchLevel(id: string): Promise<LevelWithRelations> {
  const res = await fetch(`${API_BASE}/api/levels/${id}`);
  if (!res.ok) throw new Error(`Failed to load level: HTTP ${res.status}`);
  return res.json();
}

export function tileImageUrl(tileId: string): string {
  return `${API_BASE}/api/tiles/${tileId}/image`;
}
TS_EOF
```

- [ ] **Step 3: Create the GameScene at `packages/player-web/src/scenes/game-scene.ts`**

Renders level tiles in three Phaser containers (BG / GAME / FG). No physics yet — that's Task 5.

```bash
mkdir -p packages/player-web/src/scenes
cat > packages/player-web/src/scenes/game-scene.ts <<'TS_EOF'
import Phaser from 'phaser';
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
    // Phaser doesn't await preload promises by default; trigger load explicitly.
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
      const img = this.add.image(tile.x + tile.width / 2, tile.y + tile.height / 2, `tile-${tile.id}`)
        .setDisplaySize(tile.width, tile.height);
      const layer = tile.layer === 'BACKGROUND' ? this.bgLayer
        : tile.layer === 'FOREGROUND' ? this.fgLayer
        : this.gameLayer;
      layer.add(img);
    }

    // Camera: center on spawn for now
    this.cameras.main.centerOn(this.level.spawnX, this.level.spawnY);

    const msg = document.getElementById('message');
    if (msg) msg.textContent = `Loaded ${this.level.name} — ${this.level.tiles.length} tiles`;
  }
}
TS_EOF
```

- [ ] **Step 4: Update `packages/player-web/src/main.ts`**

```bash
cat > packages/player-web/src/main.ts <<'TS_EOF'
import Phaser from 'phaser';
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
    scene: new GameScene(levelId),
  });
}
TS_EOF
```

- [ ] **Step 5: Configure Vite to proxy /api to the backend**

Modify `packages/player-web/vite.config.ts`:

```bash
cat > packages/player-web/vite.config.ts <<'TS_EOF'
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: false,
      },
    },
  },
});
TS_EOF
```

- [ ] **Step 6: Build verification**

```bash
pnpm --filter @playglim/player-web build
```

Expected: exit 0; produces `dist/` with bundled HTML + JS.

If TypeScript complains about Phaser types, ensure the package.json has phaser as a dep (verified in Task 1) and tsconfig includes the right libs.

- [ ] **Step 7: Commit**

```bash
git add packages/player-web
git commit -m "feat(player-web): scaffold Phaser scene that loads and renders a level"
```

---

## Task 5: Character physics + input

**Files:**
- Modify: `packages/player-web/src/scenes/game-scene.ts`
- Create: `packages/player-web/src/scenes/character-binding.ts`

Wire `@playglim/game-core`'s character controller into Phaser. Use Arcade Physics for collision; reduce polygons to bounding rectangles.

- [ ] **Step 1: Enable Arcade Physics in main.ts**

Modify `packages/player-web/src/main.ts`, add `physics` config:

```ts
new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  backgroundColor: '#1a1a2e',
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  physics: {
    default: 'arcade',
    arcade: { gravity: { x: 0, y: 0 }, debug: false },
  },
  scene: new GameScene(levelId),
});
```

(Gravity is 0 here because game-core handles it; we use Arcade for collision detection only, not its gravity.)

- [ ] **Step 2: Add the character binding module**

```bash
cat > packages/player-web/src/scenes/character-binding.ts <<'TS_EOF'
import Phaser from 'phaser';
import {
  spawn, tick, die, win,
  DEFAULT_CHARACTER_CONFIG,
  type CharacterState,
  type CharacterInput,
} from '@playglim/game-core';

const CHAR_W = 32;
const CHAR_H = 64;
const CHAR_COLOR = 0xfacc15; // yellow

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

    const input: CharacterInput = {
      left: this.cursors.left.isDown || this.wasd.A.isDown,
      right: this.cursors.right.isDown || this.wasd.D.isDown,
      jumpPressed: Phaser.Input.Keyboard.JustDown(this.cursors.up)
                || Phaser.Input.Keyboard.JustDown(this.wasd.W)
                || Phaser.Input.Keyboard.JustDown(this.spaceKey),
    };

    // Sync state from physics body (post-collision position from previous tick)
    this.state = {
      ...this.state,
      x: this.body.x,
      y: this.body.y,
      onGround: this.body.body.blocked.down || this.body.body.touching.down,
    };

    this.state = tick(this.state, input, dt);

    // Push velocity into the physics body — Phaser's Arcade integrates position
    // and resolves collisions on the next physics step.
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
TS_EOF
```

- [ ] **Step 3: Wire collisions into GameScene**

Modify `packages/player-web/src/scenes/game-scene.ts` — add character + collisions in `create()`:

Replace the existing `create()` body with:

```ts
create() {
  if (!this.level) return;
  this.bgLayer = this.add.container(0, 0);
  this.gameLayer = this.add.container(0, 0);
  this.fgLayer = this.add.container(0, 0);

  for (const tile of this.level.tiles) {
    const img = this.add.image(tile.x + tile.width / 2, tile.y + tile.height / 2, `tile-${tile.id}`)
      .setDisplaySize(tile.width, tile.height);
    const layer = tile.layer === 'BACKGROUND' ? this.bgLayer
      : tile.layer === 'FOREGROUND' ? this.fgLayer
      : this.gameLayer;
    layer.add(img);
  }

  // Build collision bodies from level shapes (bounding-rect approximation).
  const walls = this.physics.add.staticGroup();
  const hazards = this.physics.add.staticGroup();
  const exits = this.physics.add.staticGroup();
  for (const cs of this.level.collisionShapes) {
    const verts = cs.vertices as [number, number][];
    const xs = verts.map((v) => v[0]);
    const ys = verts.map((v) => v[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const w = maxX - minX, h = maxY - minY;
    const cx = minX + w / 2, cy = minY + h / 2;
    const rect = this.add.rectangle(cx, cy, w, h, 0, 0);
    const target = cs.type === 'WALL' ? walls : cs.type === 'EXIT' ? exits : hazards;
    target.add(rect);
    this.physics.add.existing(rect, true); // static
  }

  this.character = new CharacterBinding(this, this.level.spawnX, this.level.spawnY);

  this.physics.add.collider(this.character.body, walls);
  this.physics.add.overlap(this.character.body, hazards, () => {
    if (this.character.state.status === 'alive') {
      this.character.markDead();
      this.time.delayedCall(500, () => this.character.respawn());
    }
  });
  this.physics.add.overlap(this.character.body, exits, () => {
    if (this.character.state.status === 'alive') {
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
  // Stub for Task 6 — replace alert with proper UI
  setTimeout(() => alert('You win!'), 50);
}

character?: CharacterBinding;
```

Add the import at the top:

```ts
import { CharacterBinding } from './character-binding.js';
```

- [ ] **Step 4: Build verification**

```bash
pnpm --filter @playglim/player-web build
```

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add packages/player-web
git commit -m "feat(player-web): add character physics, input, and WALL/HAZARD/EXIT collisions"
```

---

## Task 6: Win/lose UI + restart

**Files:**
- Modify: `packages/player-web/src/scenes/game-scene.ts`
- Modify: `packages/player-web/index.html`

Replace the placeholder `alert('You win!')` from Task 5 with a proper DOM overlay (HTML, not Phaser, simpler and more accessible).

- [ ] **Step 1: Add modal markup + styles to index.html**

Modify `packages/player-web/index.html`:

```bash
cat > packages/player-web/index.html <<'HTML_EOF'
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Glim — Play</title>
    <style>
      html, body { margin: 0; padding: 0; height: 100%; background: #000; overflow: hidden;
                   font-family: system-ui; }
      #app { width: 100vw; height: 100vh; }
      #message { position: fixed; top: 20px; left: 20px; color: white;
                 font-size: 14px; opacity: 0.7; pointer-events: none; }
      #modal { position: fixed; inset: 0; display: none; align-items: center;
               justify-content: center; background: rgba(0,0,0,0.6); z-index: 10; }
      #modal.show { display: flex; }
      #modal .panel { background: #1a1a2e; color: white; padding: 32px 48px;
                       border-radius: 12px; text-align: center; min-width: 280px; }
      #modal h2 { margin: 0 0 16px; font-size: 28px; }
      #modal button { margin: 8px; padding: 10px 20px; font-size: 16px;
                       border: 1px solid #444; background: #333; color: white;
                       border-radius: 6px; cursor: pointer; }
      #modal button:hover { background: #555; }
    </style>
  </head>
  <body>
    <div id="app"></div>
    <div id="message"></div>
    <div id="modal">
      <div class="panel">
        <h2 id="modal-title">You win!</h2>
        <button id="btn-replay">Play again</button>
        <button id="btn-edit">Edit level</button>
      </div>
    </div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
HTML_EOF
```

- [ ] **Step 2: Replace `showWinModal` with real DOM modal in game-scene.ts**

Find the `showWinModal()` method and the `alert(...)` line. Replace with:

```ts
private showWinModal() {
  const modal = document.getElementById('modal');
  const title = document.getElementById('modal-title');
  const replay = document.getElementById('btn-replay');
  const edit = document.getElementById('btn-edit');
  if (!modal || !title || !replay || !edit) return;

  title.textContent = 'You win!';
  modal.classList.add('show');

  const close = () => {
    modal.classList.remove('show');
    replay.removeEventListener('click', onReplay);
    edit.removeEventListener('click', onEdit);
  };
  const onReplay = () => {
    close();
    this.character?.respawn();
  };
  const onEdit = () => {
    close();
    window.location.href = `/?levelId=${this.levelId}`; // editor URL when editor-web is wired
  };
  replay.addEventListener('click', onReplay);
  edit.addEventListener('click', onEdit);
}
```

(The `window.location.href` for "Edit level" is a placeholder — at MVP the player and editor live on different ports so navigation across them needs cross-origin handling. For now it just reloads the player. Replace with editor URL once the player/editor URL routing is finalized in a future plan.)

- [ ] **Step 3: Build verification**

```bash
pnpm --filter @playglim/player-web build
```

Expected: exit 0.

- [ ] **Step 4: Commit**

```bash
git add packages/player-web
git commit -m "feat(player-web): replace alert win UI with DOM modal (replay + edit)"
```

---

## Task 7: End-to-end smoke test

**Files:** none modified. Verification only.

The implementer cannot fully verify gameplay automatically — that requires a human playing. They verify the stack starts cleanly, the player loads a level, no console errors, then hand off the visual confirmation to the user.

- [ ] **Step 1: Bring up the docker stack and start the server**

```bash
docker compose up -d postgres minio
SETTINGS_ENCRYPTION_KEY=$(grep SETTINGS_ENCRYPTION_KEY .env | cut -d= -f2 | head -1) \
  pnpm --filter @playglim/server dev &
SERVER_PID=$!
until curl -s http://localhost:3001/api/health >/dev/null 2>&1; do sleep 1; done
```

- [ ] **Step 2: Create a tiny test level via API**

```bash
LEVEL_ID=$(curl -s -X POST http://localhost:3001/api/levels \
  -H "Content-Type: application/json" \
  -d '{"name":"Smoke Test"}' | grep -o '"id":"[^"]*"' | cut -d'"' -f4)
echo "Level ID: $LEVEL_ID"
```

- [ ] **Step 3: Add an EXIT collision and a WALL floor (no tiles needed)**

```bash
# Floor wall under spawn
curl -s -X POST http://localhost:3001/api/collisions \
  -H "Content-Type: application/json" \
  -d "{\"levelId\":\"$LEVEL_ID\",\"type\":\"WALL\",\"vertices\":[[-200,100],[200,100],[200,150],[-200,150]]}" >/dev/null

# Exit a bit to the right
curl -s -X POST http://localhost:3001/api/collisions \
  -H "Content-Type: application/json" \
  -d "{\"levelId\":\"$LEVEL_ID\",\"type\":\"EXIT\",\"vertices\":[[150,50],[200,50],[200,100],[150,100]]}" >/dev/null

# Update spawn position
curl -s -X PATCH http://localhost:3001/api/levels/$LEVEL_ID \
  -H "Content-Type: application/json" \
  -d '{"spawnX":-100,"spawnY":0}' >/dev/null  # if PATCH supports spawn — may need adjustment
```

(Note: existing PATCH /api/levels/:id only supports name/stylePrompt/themePrompt per current code. The spawn won't update through the API yet; that's a Plan #5 editor concern. For the smoke test, character will spawn at default 0,0 which is above the floor — fine.)

- [ ] **Step 4: Verify server returns the level**

```bash
curl -s http://localhost:3001/api/levels/$LEVEL_ID | head -200
```

Expected: JSON with the level + 0 tiles + 2 collision shapes.

- [ ] **Step 5: Start the player-web dev server in the background**

```bash
pnpm --filter @playglim/player-web dev &
PLAYER_PID=$!
sleep 5
```

- [ ] **Step 6: Verify the player URL responds**

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:5174/?levelId=$LEVEL_ID"
```

Expected: `200`. The Phaser app is server-rendered as a static index.html that boots Phaser client-side; the HTTP response is just the HTML.

- [ ] **Step 7: Hand off to the user for visual verification**

Print a clear message:

```bash
echo ""
echo "=================================================="
echo "MANUAL VERIFICATION REQUIRED"
echo ""
echo "Open: http://localhost:5174/?levelId=$LEVEL_ID"
echo ""
echo "Expected:"
echo "- A dark canvas appears"
echo "- After ~1 second, a yellow rectangle (character) appears and falls"
echo "- It lands on an invisible floor (the WALL collision)"
echo "- Press Right Arrow or D to walk right"
echo "- Press Space or Up Arrow or W to jump"
echo "- Walking into the right edge area should trigger a 'You win!' modal"
echo "- Press R to restart"
echo ""
echo "If anything is broken, check the browser console."
echo "=================================================="
```

Then leave the servers running for the user to inspect, or kill them:

```bash
# Optional teardown after confirmation
# kill $SERVER_PID $PLAYER_PID 2>/dev/null
# wait 2>/dev/null
```

---

## Done criteria

1. `pnpm build` succeeds across all 6 packages.
2. `pnpm test` passes (4 + 58 + 10 = 72 expected; minor variation OK).
3. `packages/player-web/dist/` builds with Phaser bundled.
4. `GET /api/levels/:id` returns level + tiles + collisions.
5. `GET /api/tiles/:id/image` streams image bytes with cache headers.
6. `@playglim/game-core` exports `spawn`, `tick`, `die`, `win`, `DEFAULT_CHARACTER_CONFIG`.
7. `http://localhost:5174/?levelId=<id>` renders the level via Phaser, shows a character, accepts input, dies on HAZARD, wins on EXIT.
8. All commits on `main`.
