# Glim Multiplayer (Colyseus Ghost Mode) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Add ghost-mode multiplayer to Glim using Colyseus. When two browsers open `?levelId=X` against the same server, each player sees the other as a semi-transparent silhouette with a name label. No collisions between players. The room id IS the level id, so "share a level URL" = "join a multiplayer session."

**Architecture:** Colyseus server attached to the existing Fastify HTTP server (shares port 3001, transport at the WebSocket upgrade endpoint). One `GameRoom` class with a schema state of `players: Map<sessionId, { x, y, name }>`. Room id matches level id (Colyseus matchmaker uses `joinOrCreate` keyed by levelId). Each client is authoritative for its own player position — sends `move` messages at 20Hz; the server just stores and broadcasts the state. No collisions between players (ghost mode), no cheat detection (open source, low stakes).

**Tech Stack:** Colyseus 0.16+, @colyseus/schema, @colyseus/ws-transport, colyseus.js (client), Phaser 4, TypeScript.

**Source spec:** `docs/superpowers/specs/2026-04-26-glim-oss-relaunch-design.md` (sections "Multiplayer model (MVP)" and "Server (server) MVP additions" — Colyseus integration).

---

## Pre-flight notes

- The user works directly on `main`. No worktree.
- The Glim docker stack must be running.
- Plan #4 already wired `player-web` with character + physics. Multiplayer adds a second layer: rendering remote players, sending own position.

---

## Task 1: Pre-flight + add Colyseus deps

**Files:**
- Modify: `packages/server/package.json` (+ colyseus, @colyseus/schema, @colyseus/ws-transport)
- Modify: `packages/player-web/package.json` (+ colyseus.js)

- [ ] **Step 1: Pre-flight**

```bash
git status --short
docker compose ps
pnpm test 2>&1 | grep -E "Tests|Test Files"
git log -1 --oneline
```

Expected: clean, healthy, 71 tests pass.

- [ ] **Step 2: Add server deps**

```bash
pnpm --filter @playglim/server add colyseus @colyseus/schema @colyseus/ws-transport
```

- [ ] **Step 3: Add client dep**

```bash
pnpm --filter @playglim/player-web add colyseus.js
```

- [ ] **Step 4: Verify both build**

```bash
pnpm --filter @playglim/server build
pnpm --filter @playglim/player-web build
```

Expected: both exit 0.

- [ ] **Step 5: Commit**

```bash
git add packages/server packages/player-web pnpm-lock.yaml
git commit -m "build: add Colyseus deps for multiplayer (server + colyseus.js client)"
```

---

## Task 2: Server-side GameRoom + Colyseus integration

**Files:**
- Create: `packages/server/src/multiplayer/state.ts`
- Create: `packages/server/src/multiplayer/game-room.ts`
- Modify: `packages/server/src/server.ts`

- [ ] **Step 1: Create the schema state**

```bash
mkdir -p packages/server/src/multiplayer
cat > packages/server/src/multiplayer/state.ts <<'TS_EOF'
import { Schema, MapSchema, type } from '@colyseus/schema';

export class PlayerSchema extends Schema {
  @type('number') x = 0;
  @type('number') y = 0;
  @type('string') name = 'anonymous';
}

export class GameRoomState extends Schema {
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
}
TS_EOF
```

- [ ] **Step 2: Create the GameRoom**

```bash
cat > packages/server/src/multiplayer/game-room.ts <<'TS_EOF'
import { Room, Client } from '@colyseus/core';
import { GameRoomState, PlayerSchema } from './state.js';

interface JoinOptions {
  name?: string;
}

interface MoveMessage {
  x: number;
  y: number;
}

export class GameRoom extends Room<GameRoomState> {
  override async onCreate() {
    this.setState(new GameRoomState());
    this.setPatchRate(50); // ~20 Hz broadcast cadence

    this.onMessage('move', (client, msg: MoveMessage) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      if (typeof msg?.x !== 'number' || typeof msg?.y !== 'number') return;
      player.x = msg.x;
      player.y = msg.y;
    });
  }

  override onJoin(client: Client, options: JoinOptions = {}) {
    const player = new PlayerSchema();
    player.name = (options.name ?? 'anonymous').slice(0, 32);
    this.state.players.set(client.sessionId, player);
  }

  override onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
  }
}
TS_EOF
```

- [ ] **Step 3: Wire Colyseus into the Fastify server**

Edit `packages/server/src/server.ts`. Add the imports and start the Colyseus server attached to Fastify's underlying HTTP server. The relevant chunk to add (after `app.listen(...)` call):

Insert these imports near the top (with the other imports):

```ts
import { Server as ColyseusServer } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { GameRoom } from './multiplayer/game-room.js';
```

Replace the `await app.listen(...)` block with:

```ts
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`Server running on http://localhost:${config.port}`);

const gameServer = new ColyseusServer({
  transport: new WebSocketTransport({ server: app.server }),
});
gameServer.define('game', GameRoom);
console.log(`Multiplayer rooms attached to ${config.port} (Colyseus)`);
```

(Colyseus mounts its WebSocket transport on the same HTTP server Fastify uses, so REST and WS share the port. The `define('game', GameRoom)` line registers the room class under the name 'game'; clients call `joinOrCreate('game', { ...options })`.)

The `app.server` property is Fastify's underlying Node `http.Server` instance.

- [ ] **Step 4: Verify the build**

```bash
pnpm --filter @playglim/server build
```

Expected: exit 0. If TypeScript complains that `app.server` doesn't exist, ensure the Fastify version exposes it (Fastify 5 does — accessible after the listen call).

- [ ] **Step 5: Smoke-start the server briefly**

```bash
SETTINGS_ENCRYPTION_KEY=$(grep SETTINGS_ENCRYPTION_KEY .env | cut -d= -f2 | head -1) \
  timeout 4 pnpm --filter @playglim/server dev 2>&1 | head -25 || true
```

Expected: log output should include both `Server running on http://localhost:3001` AND `Multiplayer rooms attached to 3001 (Colyseus)`.

- [ ] **Step 6: Commit**

```bash
git add packages/server
git commit -m "feat(server): add Colyseus GameRoom (ghost-mode multiplayer)"
```

---

## Task 3: Client-side room join + position broadcast

**Files:**
- Create: `packages/player-web/src/scenes/multiplayer-binding.ts`
- Modify: `packages/player-web/src/scenes/game-scene.ts`

The multiplayer binding owns the Colyseus client/room connection and exposes:
- `connect(levelId, getName)` — opens the room
- `sendPosition(x, y)` — called from the game loop at 20 Hz
- A way to subscribe to remote-player add/change/remove events for rendering

- [ ] **Step 1: Create the binding**

```bash
cat > packages/player-web/src/scenes/multiplayer-binding.ts <<'TS_EOF'
import { Client, Room } from 'colyseus.js';

const SERVER_WS = (import.meta.env.VITE_MULTIPLAYER_WS as string | undefined)
  ?? `ws://${window.location.hostname}:3001`;

export interface RemotePlayerSnapshot {
  sessionId: string;
  x: number;
  y: number;
  name: string;
}

export type PlayerEventHandler = (snapshot: RemotePlayerSnapshot) => void;

export class MultiplayerBinding {
  private client: Client;
  private room?: Room;
  private lastSentX = NaN;
  private lastSentY = NaN;
  onAdd?: PlayerEventHandler;
  onChange?: PlayerEventHandler;
  onRemove?: (sessionId: string) => void;

  constructor() {
    this.client = new Client(SERVER_WS);
  }

  async connect(levelId: string, name: string): Promise<void> {
    this.room = await this.client.joinOrCreate('game', { name, levelId });
    const room = this.room;

    room.state.players.onAdd((player: any, sessionId: string) => {
      if (sessionId === room.sessionId) return;
      this.onAdd?.({ sessionId, x: player.x, y: player.y, name: player.name });
      player.onChange(() => {
        this.onChange?.({ sessionId, x: player.x, y: player.y, name: player.name });
      });
    });

    room.state.players.onRemove((_player: any, sessionId: string) => {
      if (sessionId === room.sessionId) return;
      this.onRemove?.(sessionId);
    });
  }

  sendPosition(x: number, y: number): void {
    if (!this.room) return;
    if (x === this.lastSentX && y === this.lastSentY) return;
    this.lastSentX = x;
    this.lastSentY = y;
    this.room.send('move', { x, y });
  }

  ownSessionId(): string | undefined {
    return this.room?.sessionId;
  }

  async leave(): Promise<void> {
    await this.room?.leave();
    this.room = undefined;
  }
}
TS_EOF
```

- [ ] **Step 2: Wire the binding into GameScene**

Modify `packages/player-web/src/scenes/game-scene.ts`. Import the binding, create one in `create()`, connect after the level loads, send position each frame in `update()`, and render remote players as semi-transparent rectangles with a name above.

Add at the top:

```ts
import { MultiplayerBinding, type RemotePlayerSnapshot } from './multiplayer-binding.js';
```

Inside the GameScene class, add a property:

```ts
private multiplayer?: MultiplayerBinding;
private remoteGhosts = new Map<string, { rect: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }>();
```

In `create()`, after constructing the character, add:

```ts
this.multiplayer = new MultiplayerBinding();
this.multiplayer.onAdd = (snap) => this.spawnGhost(snap);
this.multiplayer.onChange = (snap) => this.updateGhost(snap);
this.multiplayer.onRemove = (sessionId) => this.removeGhost(sessionId);
this.multiplayer.connect(this.levelId, 'Anonymous').catch((e) => {
  console.warn('Multiplayer connection failed:', e);
});
```

In `update()`, after `this.character.update(...)`:

```ts
if (this.multiplayer && this.character) {
  this.multiplayer.sendPosition(this.character.body.x, this.character.body.y);
}
```

Add the helper methods at the end of the class:

```ts
private spawnGhost(snap: RemotePlayerSnapshot): void {
  const rect = this.add.rectangle(snap.x, snap.y, 32, 64, 0xfacc15, 0.35);
  const label = this.add.text(snap.x, snap.y - 50, snap.name, {
    fontFamily: 'system-ui', fontSize: '12px', color: '#ffffff',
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
```

- [ ] **Step 3: Verify build**

```bash
pnpm --filter @playglim/player-web build
```

Expected: exit 0.

- [ ] **Step 4: Commit**

```bash
git add packages/player-web
git commit -m "feat(player-web): connect to Colyseus room, send own position, render remote ghosts"
```

---

## Task 4: Final smoke verification

- [ ] **Step 1: Build everything + tests**

```bash
pnpm build
pnpm test
```

Expected: 6 packages, 71 tests pass.

- [ ] **Step 2: Manual two-tab smoke test**

Provide instructions for the user (server already running from prior tests):

```
=================================================================
MANUAL VERIFICATION
=================================================================

1. Server should already be running. If not:
   SETTINGS_ENCRYPTION_KEY=... pnpm --filter @playglim/server dev

2. Player-web dev server:
   pnpm --filter @playglim/player-web dev

3. Open TWO browser windows side by side, both at:
   http://localhost:5174/?levelId=<some-existing-level-id>

   (Use a level created earlier — for example any level you imported
    or generated. The smoke-test level from Plan #4 works.)

4. Expected:
   - In each window: your own yellow character (full opacity)
   - In each window: a SEMI-TRANSPARENT yellow ghost of the OTHER
     window's character, with 'Anonymous' label above
   - Move in window 1 with arrows -> the ghost moves in window 2
     within ~50ms
   - Close window 2 -> ghost disappears in window 1

5. To verify with the docker-deployed server, the WebSocket URL is
   ws://localhost:3001 (configurable via VITE_MULTIPLAYER_WS).
=================================================================
```

---

## Done criteria

1. `colyseus`, `@colyseus/schema`, `@colyseus/ws-transport` in `packages/server/package.json`.
2. `colyseus.js` in `packages/player-web/package.json`.
3. Server starts and logs both REST and Colyseus messages.
4. `pnpm build` clean for 6 packages.
5. `pnpm test` passes (71).
6. Two browser tabs at the same `?levelId=X` see each other's character as a ghost rectangle with name above.
7. Position updates flow at ~20 Hz with smooth ghost movement.
8. Closing one tab removes the ghost from the other.
9. All commits on `main`.
