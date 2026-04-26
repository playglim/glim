# Glim — Open Source Relaunch Design Spec

**Date:** 2026-04-26
**Status:** Approved for implementation planning
**Supersedes:** all prior project naming and positioning ("Embers of Life" working title)

## Vision

Glim is an open-source 2D platformer where every level is a unique world generated from text prompts using AI. Creators build levels in their browser by writing style and theme prompts, drawing collisions, and placing tiles whose backgrounds are AI-generated. Players reach the level via URL and play it together with anyone else who has that URL — multiplayer ghost mode from day one.

The differentiator is the combination: existing user-content platformers (Mario Maker, Levelhead, Geometry Dash) ship one fixed art style; Glim ships infinite visual variety because the art is part of the creative act. No prior community-content platformer has built on AI-generated worlds.

## Anti-scope

These things are explicitly out of scope and should not be added without revisiting this spec:

- A general-purpose game engine — Glim is one specific game; mechanics are fixed, not user-configurable.
- An editor for non-platformer genres (RPG, strategy, top-down).
- A scripted single-player campaign — there is no story written by us; "campaign" is a curated subset of community levels.
- Custom scripting in the editor (Lua, visual programming) — would push the project toward generic engine territory.
- Any monetization mechanisms (payments, subscriptions, microtransactions).
- Any messaging suggesting an "official hosted portal" launch as a commercial product.

## Pillars

Every design decision must be justified against these four pillars:

1. **Low creation barrier** — a creator should make their first level in five minutes, without reading documentation.
2. **AI-first** — when a feature can use AI, AI is the default approach. (This is how *we build*; not a contributor mandate.)
3. **Reproducible self-host** — `docker-compose up` produces a working stack on any machine.
4. **Multi-user from day one** — every level has a URL; opening the URL puts you in a real-time multiplayer session.

## User profiles

| Profile | What they do | What we provide |
|---|---|---|
| Player | Plays community levels, optionally with friends | URL-shareable levels, ghost-mode multiplayer |
| Creator | Builds levels in browser | Visual editor with AI tile generation |
| Self-hoster | Runs own instance | `docker-compose up`, BYOK AI keys, encrypted creds |
| Contributor | Writes code/issues | Clean monorepo, minimal CONTRIBUTING, dev-setup in one command |

## Naming and identity

Locked decisions:

- **Project name:** Glim
- **Domain:** playglim.com
- **GitHub organization:** `playglim` (already created at https://github.com/playglim)
- **Main repository:** `playglim/glim` (or `playglim/app` — final choice during scaffolding)
- **Demo content repository:** `playglim/demo-levels`
- **npm scope:** `@playglim/*`
- **Bundle file extension:** `.glim`
- **License:** MIT

## Architecture

### Package layout (monorepo)

```
packages/
  shared/         # cross-cutting: types, DTOs, level format, wire protocol
  engine/         # 2D rendering primitives, asset loading, viewport
                  #   no game-specific logic, no networking
  game-core/      # game's specific logic: character controller, entity types,
                  #   win conditions; framework-agnostic, runs in browser AND node
  editor-web/     # browser-only: level editor (Pixi-based, refactor of current frontend)
  player-web/     # browser-only: game runtime (Phaser 4, loads level, joins room)
  server/         # Fastify + Prisma + Colyseus + WebSocket; current backend extended
```

Critical property: `engine` and `game-core` are pure (no DOM, no network, no Prisma). This enables:

- Server-side validation of player movement (future anti-cheat).
- Headless tests of game logic in Vitest without a browser.
- A future CLI for testing levels.

### Dependency graph

- `shared` — depends on nothing.
- `engine` — depends on Pixi (used by editor) and Phaser (used by player). Provides shared abstractions like `Viewport`, `AssetLoader`. May end up split into `engine-pixi` / `engine-phaser` if abstractions don't cleanly cover both renderers; defer this decision until coding reveals the answer.
- `game-core` — depends on `shared`. No renderer.
- `editor-web` — depends on `shared`, `engine` (Pixi side).
- `player-web` — depends on `shared`, `engine` (Phaser side), `game-core`, Colyseus client.
- `server` — depends on `shared`. Optionally `game-core` later for server-side validation.

### Migration from current state

The current monorepo has `packages/shared`, `packages/backend`, `packages/frontend`. Migration is incremental:

1. Rename `packages/backend` to `packages/server`.
2. Split `packages/frontend` into `packages/editor-web` (the existing editor) and `packages/player-web` (new, empty initially).
3. Extract pure rendering/viewport code from `editor-web` to new `packages/engine`.
4. Create `packages/game-core` empty initially; populate as character controller is implemented.
5. Globally rename `@embers/*` to `@playglim/*` across all package.json and imports.

The existing AI provider system (`packages/backend/src/ai/*`), Prisma schema, MinIO storage, and AI tile generation routes are preserved as-is. They become part of the new `packages/server`.

## Tech stack

### Confirmed (in use, no change)

| Layer | Technology | Reason to keep |
|---|---|---|
| Language | TypeScript | Standard, large community for OSS |
| Backend framework | Fastify | Modern, fast, typed, popular |
| ORM | Prisma | Most popular modern TS ORM |
| Database | PostgreSQL | Standard, supports JSON, future pgvector |
| Object storage | MinIO | S3-compatible, runs in docker-compose |
| Frontend framework | React 19 | Largest community, easy contributor onboarding |
| Frontend state | Zustand | Simple, popular, no boilerplate |
| Build tool | Vite 6 | Best in class for new projects |
| Monorepo tooling | pnpm + Turbo | Standard for modern TS monorepos |
| AI integration | Vercel AI SDK | Provider-agnostic, popular |
| Tests | Vitest | Modern Jest-compatible standard |
| Container | docker-compose | Standard self-host |

### New additions

| Layer | Technology | Reason |
|---|---|---|
| Game runtime (player-web) | **Phaser 4** | Provides physics, input, scenes, audio out of the box; saves months of platformer work; large game-dev community |
| Multiplayer (server) | **Colyseus** | Purpose-built multiplayer game framework: rooms, schema state sync, reconnection; saves weeks vs. raw WebSockets |

Phaser 4 was released as stable in 2026 with a rebuilt WebGL renderer. We adopt it greenfield in `player-web` (no Phaser 3 migration concerns).

### Editor (no change)

`editor-web` keeps using PixiJS 8 (already implemented). Pixi is the right tool for a CAD-like editing surface; Phaser would add unnecessary game-framework overhead for a non-game surface.

### Deferred decisions (not MVP)

- **Auth:** when needed, prefer Lucia or Better-Auth (framework-agnostic, OSS-friendly self-host). Skip in MVP — anonymous IDs.
- **Audio/music providers:** new provider type for AI-generated audio (Suno, ElevenLabs). Deferred.
- **E2E tests:** Playwright when the editor is feature-rich enough to justify.

## Multiplayer model (MVP)

Ghost-mode multiplayer using Colyseus:

- Room per level: `roomId === levelId`. Joining `playglim.com/play/<levelId>` creates or joins that room.
- Each client is authoritative for its own player position. No server-side validation in MVP.
- Server broadcasts position updates to all clients in the room at ~20 Hz.
- Clients see other players as semi-transparent silhouettes with a name label above (from `authorName` or "anonymous").
- No collisions between players (they pass through each other).
- No cheat detection. Open-source, low-stakes; defer to roadmap if abuse appears.

Wire protocol uses Colyseus schema (binary delta sync). Schema lives in `packages/shared` so client and server use the same definitions.

## Data model

### Schema changes (Prisma)

Add to `Level`:

```prisma
model Level {
  id              String           @id @default(uuid())
  name            String
  authorName      String           @default("anonymous")
  stylePrompt     String           @db.Text @default("")
  themePrompt     String           @db.Text @default("")
  spawnX          Float            @default(0)
  spawnY          Float            @default(0)
  publishedAt     DateTime?
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt
  tiles           Tile[]
  collisionShapes CollisionShape[]
}
```

Add new value to `CollisionType`:

```prisma
enum CollisionType {
  WALL
  HAZARD
  WATER
  EXIT     // new — entering this shape ends the level as a win
}
```

Add depth layers to `Tile`:

```prisma
enum TileLayer {
  BACKGROUND      // decorative, behind play
  GAME            // playable layer (default)
  FOREGROUND      // decorative, in front of play
}

model Tile {
  // existing fields preserved
  layer    TileLayer @default(GAME)
}
```

`zIndex` stays on `Tile` for ordering within a layer.

### Migration approach

A single Prisma migration adds the new fields with sensible defaults:

- `spawnX`, `spawnY`: default 0 (creator sets on first edit).
- `authorName`: default "anonymous".
- `publishedAt`: NULL (existing levels become drafts).
- `updatedAt`: defaults to `now()` or `createdAt`.
- `Tile.layer`: defaults to GAME.
- `EXIT` enum value: additive, no data migration needed.

No backfill required. Hard cutover (consistent with project preference against backwards-compat shims).

### Bundle format (`.glim`)

A `.glim` file is a ZIP archive with this structure:

```
my-level.glim/
  level.json
  assets/
    tile-001.webp
    tile-002.webp
    ...
```

The canonical format is the bundle, not the JSON alone. Levels must ship with their assets; players never re-generate art at load time (that would require AI keys and produce non-deterministic results).

`level.json` schema:

```jsonc
{
  "version": 1,
  "name": "Level name",
  "author": "anonymous",
  "stylePrompt": "...",
  "themePrompt": "...",
  "spawn": { "x": 100, "y": 500 },
  "tiles": [
    {
      "x": 0, "y": 0, "width": 512, "height": 512,
      "layer": "GAME",
      "imageRef": "assets/tile-001.webp",
      "prompt": "...",
      "zIndex": 0
    }
  ],
  "collisionShapes": [
    { "type": "WALL", "vertices": [[0,600],[800,600],[800,650],[0,650]] },
    { "type": "EXIT", "vertices": [[750,500],[800,500],[800,550],[750,550]] }
  ]
}
```

`"version": 1` enables future schema migrations.

`imageRef` is a relative path inside the bundle. The internal storage layer (Prisma + MinIO) keeps `imageKey` (a MinIO object key); export and import translate between the two.

### Type sharing

`packages/shared/src/types/` defines once:

- `Level` (Prisma-aligned, used by frontend and backend)
- `LevelFile` (the `.glim` JSON shape)
- Converters `levelToFile(level): LevelFile`, `fileToLevel(file): Prisma.LevelCreateInput`

All packages import from `@playglim/shared`.

## Demo content distribution

Demo levels are not bundled with the application repository. They live in a separate repository `playglim/demo-levels`:

```
demo-levels/
  index.json                   # list of available demos with metadata
  embers-tutorial/
    level.json
    assets/
  cave-of-light/
    level.json
    assets/
  ...
```

A GitHub Action (or manual script) builds `.glim` zips on push and either commits them as artifacts or publishes them as release assets.

In the application:

- First-run UI shows a "Browse demo levels" entry point.
- Clicking it fetches `https://raw.githubusercontent.com/playglim/demo-levels/main/index.json`.
- Each entry shows name, author, thumbnail (if present in metadata).
- Clicking a demo triggers an import via `POST /api/levels/import-url`.

This means a self-hoster with no AI keys can play immediately — they can create new content only after configuring keys.

### Import endpoint

`POST /api/levels/import-url` with body `{ "url": "..." }`:

1. Validate URL scheme is HTTPS.
2. Download with size cap (50 MB).
3. Validate it is a ZIP and contains `level.json`.
4. Validate `level.json` against the bundle schema.
5. Validate referenced asset files exist in the ZIP and are within size/count limits.
6. Upload assets to MinIO under fresh keys.
7. Create `Level` and `Tile` records pointing to those keys.
8. Return the new `levelId`.

No URL whitelist in MVP — open by design (consistent with self-host philosophy). If a hosted portal is ever launched, it can add its own moderation layer there.

## AI pipeline

### Existing infrastructure (preserved as-is)

The current system stays:

- `AiFactory` (60-second cache, dedupes concurrent creations).
- Provider Registry (OpenAI `gpt-image-2`, Gemini `Imagen`, plus text models).
- `AiProviderCredential` (AES-256-GCM encrypted) and `AiSettings` (active provider/model selection).
- Settings UI for credential entry and provider selection.
- `image-composer.service.ts` (sharp-based post-processing).

No refactor needed. This is moved into `packages/server` along with the rest of the backend.

### MVP additions

None beyond what is already implemented. The naming-internal "AI-first" pillar applies to design decisions in future features but does not require new MVP infrastructure.

### Out of scope for MVP

- Caching of generated images (rejected — re-rolls are common in creative work, complicates invalidation).
- Cost transparency UI (provider pricing changes too often; BYOK means user has own bill).
- Audio/music providers (deferred).
- AI-generated full levels from a single prompt (deferred — high value as future demo, requires stable bundle schema first).
- Embeddings / pgvector for similarity search (deferred — discoverability is a portal feature, not an MVP feature).

### BYOK declarations (in README)

The README must state plainly:

1. The application ships with no default AI keys.
2. Credentials are stored AES-256-GCM encrypted in PostgreSQL.
3. `SETTINGS_ENCRYPTION_KEY` must be set by the self-hoster.
4. No traffic is proxied through any servers operated by the maintainers — self-host is total privacy.
5. Multiple providers are supported; the operator chooses.

## Proof-of-concept (MVP) scope

The MVP demonstrates the entire core loop end-to-end:

1. Open `playglim.com` in a browser, land in `editor-web`.
2. Click "Browse demo levels", pick one, it imports and opens.
3. Or click "New level", enter style and theme prompts, generate AI tiles, place them, paint collisions, set spawn and exit.
4. Click "Play", `player-web` opens with this level.
5. Walk, jump, die on hazards, reach the EXIT shape, see win screen.
6. Copy the play URL, send to a friend.
7. Friend opens URL, joins same Colyseus room, both see each other as ghosts.

### Editor (`editor-web`) MVP additions

- Layer switcher: `BG | GAME | FG` toolbar tabs.
- "Place Spawn" tool: click on canvas to set `spawnX/spawnY`.
- New collision type `EXIT` in the collision tool palette.
- "Play" button: opens new tab to `/play/<levelId>`.
- "Export" button: downloads `.glim` bundle.
- "Import from URL" form (or button on empty state) for `.glim` URL import.

### Player runtime (`player-web`) MVP

- Phaser 4 application, single scene.
- Character: a 32x64 pixel rectangle (placeholder; AI-generated sprite is roadmap).
- Controls: arrow keys / WASD to move, space to jump, R to restart.
- Physics: Phaser Arcade, gravity ~800 px/s².
- Collisions: with WALL shapes (block), HAZARD shapes (die + restart), EXIT shape (show win modal).
- Renders three Phaser containers in BG → GAME → FG order. Parallax scroll factors deferred.
- Win modal: "You win!" with "Play again" and "Edit level" buttons.

### Server (`server`) MVP additions

- New endpoint `POST /api/levels/import-url`.
- New endpoint `GET /api/levels/:id/export` returning `.glim` zip.
- Colyseus integration:
  - Room per `levelId`.
  - Schema: `players: Map<sessionId, { x, y, name }>`.
  - Position broadcast at ~20 Hz.
  - No server-side validation (ghost mode).

Existing endpoints (`/api/levels`, `/api/tiles`, `/api/generate/*`, `/api/settings/*`) stay.

### Demo levels repository MVP

- 3 to 5 hand-built demos, each its own folder with `level.json` and `assets/`.
- An `index.json` listing them with names and (optional) thumbnails.
- Build script that produces `.glim` zips on demand.

### MVP anti-scope (explicit no's)

- No auth, no user accounts.
- No public level browsing or discovery UI inside the app (only "Browse demo levels" from the curated index).
- No likes, comments, or ratings.
- No AI-generated character sprite (placeholder rectangle).
- No enemies, items, power-ups, checkpoints.
- No audio (music or SFX).
- No AI-generated full levels from one prompt.
- No mobile or touch controls (desktop keyboard only).
- No save state, lives system, multi-stage progression.
- No Tiled or other external editor format support.
- No internationalization (English UI only).
- No public ROADMAP.md (kept private until later).

## Open source scaffolding

### Files in `playglim/glim` repository root

| File | Purpose |
|---|---|
| README.md | Hook, screenshot, quickstart, status, link to license |
| LICENSE | MIT, standard text |
| CONTRIBUTING.md | One-page: dev setup, where to file issues, where to ask questions |
| CODE_OF_CONDUCT.md | Contributor Covenant 2.1, standard text |
| CHANGELOG.md | Empty initially, format Keep-a-Changelog |
| .gitignore | Existing, plus `*.glim` if any are produced locally |
| .env.example | Updated, no `EMBERS_*` references |
| docker-compose.yml | Existing, validated after refactor |

Notably absent: ROADMAP.md, ASSETS.md (cut deliberately), CLA, DCO sign-off.

### Files in `.github/`

| File | Purpose |
|---|---|
| ISSUE_TEMPLATE/bug_report.yml | Structured bug reports |
| ISSUE_TEMPLATE/feature_request.yml | Structured feature requests |
| PULL_REQUEST_TEMPLATE.md | Brief: what, why, how tested, screenshots |
| workflows/ci.yml | Lint, typecheck, test on every PR |
| FUNDING.yml | Empty initially |

### README content (target shape, not literal text)

Keep it short. The structure to aim for:

1. Project name and one-sentence description.
2. A screenshot or animated GIF showing gameplay and editor side by side.
3. "What is Glim?" — one short paragraph.
4. Quickstart: clone, copy `.env.example`, `docker-compose up`, open browser.
5. "What makes Glim different?" — three or four bullet points (AI-generated worlds; multiplayer from day one; open source; one-command self-host).
6. Tech stack table.
7. Project status: "Glim is in early development. See open issues for current work. Contributions welcome — read CONTRIBUTING.md."
8. License line.

Do not write a manifesto, governance section, monetization plan, or public roadmap. Do not use emoji.

### CONTRIBUTING.md content (target shape)

Equally short:

1. "Found a bug? Open an issue."
2. "Want a feature? Open an issue."
3. "Want to contribute code? Here is the dev setup:" — clone, install, env, docker-compose up.
4. "Where to start?" — link to issues tagged `good first issue`.
5. "Communication" — issues for bugs/features, draft PR for in-progress work.

No detailed code conventions, no exhaustive PR process, no required sign-off, no rules around commit messages. Add such items only if and when concrete pain emerges.

### Repo structure (after refactor)

```
playglim/glim/
  packages/
    shared/
    engine/
    game-core/
    editor-web/
    player-web/
    server/
  docs/
    architecture.md
    data-model.md
    ai-providers.md
  docker-compose.yml
  README.md
  LICENSE
  CONTRIBUTING.md
  CODE_OF_CONDUCT.md
  CHANGELOG.md
  .github/
    workflows/ci.yml
    ISSUE_TEMPLATE/...
    PULL_REQUEST_TEMPLATE.md
    FUNDING.yml
```

The `docs/` directory holds short technical references for new contributors. Three files initially; more added on demand.

## Internal roadmap (private, not published)

This section documents direction for our own use. It does NOT become a public ROADMAP.md.

- **Phase 0 — MVP:** scope as defined above.
- **Phase 1 — Polish:** sprite for character (first AI-generated entity), undo/redo and clipboard in editor, mobile/touch controls if requested, error-handling polish for imports.
- **Phase 2 — Accounts and community:** Lucia or Better-Auth, "my levels" ownership, public creator profiles, community level list with simple newest/popular sort.
- **Phase 3 — Game mechanics:** introduce `LevelObject` model for non-tile entities; enemies (with AI sprite generation), items, checkpoints; signature character mechanics (dash, wall-jump, double-jump) decided per RFC.
- **Phase 4 — AI expansion:** audio/music providers, AI-generated full levels from a single prompt, embedding-based discovery with pgvector, AI-generated UI translations.
- **Phase 5 and beyond:** community-driven — race mode, PvP, mobile editor, asset packs, modding.

A public ROADMAP.md may be added later, after first community feedback shapes credible priorities.

## Implementation sequence

This is the rough order in which the migration and MVP should be built. Each item is roughly one to three days of work for a single developer, totaling about three to six weeks.

1. Reorganize monorepo: split frontend into editor-web and player-web; rename backend to server; create empty engine and game-core packages; rename `@embers/*` to `@playglim/*` everywhere.
2. Add Prisma migration for new Level fields, EXIT collision type, Tile.layer.
3. Bundle format: implement `.glim` export and import endpoints, plus shared converters in `packages/shared`.
4. `player-web` skeleton with Phaser 4: load level from server, render tiles by layer, basic character controller.
5. Character physics and collision handling against WALL/HAZARD/EXIT.
6. Editor additions: layer switcher, EXIT collision type, place-spawn tool, Play button, Export button, Import-from-URL UI.
7. Demo levels: build out `playglim/demo-levels` with three handcrafted demos, index.json, and build script.
8. Colyseus integration on server, room per levelId, position sync.
9. Multiplayer client wiring in player-web: join room, render other players as ghosts.
10. Open source scaffolding: README, LICENSE, CONTRIBUTING, CODE_OF_CONDUCT, .github templates, CI workflow.
11. End-to-end test of the happy path.
12. Polish pass and public announcement.

## Open questions to resolve during implementation

These are not blockers for the spec but will need decisions during coding:

- Should `engine` cleanly cover both Pixi (editor) and Phaser (player) abstractions, or split into `engine-pixi` and `engine-phaser`? Decide once code exists.
- Final repo name: `playglim/glim` or `playglim/app`. The first is brand-spelled, the second neutral.
- Local working directory rename: keep `embers-of-life/` or rename to `glim/`. Filesystem only, no functional impact.
- Demo levels: GitHub Releases for built `.glim` artifacts, or just commit them in the repo? Tradeoff: release artifacts are cleaner; in-repo is simpler.
</content>
</invoke>