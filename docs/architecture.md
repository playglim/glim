# Glim — Architecture

A short tour of the monorepo for new contributors. For deeper context, see [the design spec](superpowers/specs/2026-04-26-glim-oss-relaunch-design.md).

## Packages

```
packages/
  shared/        cross-cutting types, DTOs, level-file schema and converters
  engine/        rendering primitives, asset loading, viewport (used by editor)
  game-core/     game logic (character controller, win/lose); framework-agnostic
  editor-web/    browser editor (React + Pixi)
  player-web/    browser game runtime (Phaser 4 + Colyseus client)
  server/        backend (Fastify + Prisma + MinIO + Colyseus)
```

The five top-level rules:

1. `shared` depends on nothing.
2. `engine` and `game-core` are pure — no DOM, no networking, no Prisma. This makes them unit-testable in node and reusable on the server later (e.g., for authoritative simulation).
3. `editor-web` uses Pixi (CAD-like editing surface).
4. `player-web` uses Phaser 4 (game runtime with built-in physics).
5. `server` orchestrates Postgres, MinIO, AI providers, REST routes, and the Colyseus multiplayer server.

## Data flow at runtime

1. Creator opens the editor at `/`.
2. They generate AI tiles via `POST /api/generate/image` — the server calls an AI provider, post-processes the image, uploads it to MinIO, persists the Tile.
3. They paint collisions and place a spawn point. All edits go to the database via REST.
4. Clicking "Play" opens `player-web` at `/?levelId=X`.
5. Player-web fetches `GET /api/levels/:id` for level data and `GET /api/tiles/:id/image.png` for each tile.
6. Player-web also opens a Colyseus WebSocket and joins room `'game'` keyed by `levelId`. Other players in the same room appear as ghosts.

## Bundle format

A `.glim` is a ZIP with `level.json` + `assets/`. The server's `GET /api/levels/:id/export` packs a level into one; `POST /api/levels/import-url` reverses the process. See [data-model.md](data-model.md) for the schema.

## AI providers

Plugin-style. Each provider lives in `packages/server/src/ai/providers/<name>/`. Active provider + credentials are configured in the in-app Settings panel and stored encrypted in Postgres. See [ai-providers.md](ai-providers.md).
