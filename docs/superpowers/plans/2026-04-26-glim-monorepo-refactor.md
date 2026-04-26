# Glim Monorepo Refactor and Renaming Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restructure the monorepo into the package layout defined in the Glim design spec, rename `@embers/*` to `@playglim/*` everywhere, and rename infrastructure references (DB name, MinIO bucket, Docker service names) so the codebase builds, tests pass, and the dev server runs identically to before — but under the Glim brand and the new structure.

**Architecture:** Incremental refactor in a single feature branch on `main`. New empty packages (`engine`, `game-core`, `player-web`) are created first since they don't break anything. Then a single atomic commit performs the full rename of existing packages plus all import sites. Finally infrastructure files (docker-compose, turbo, README) are updated. Verification via `pnpm build`, `pnpm test`, and a manual dev-server smoke test confirms nothing regressed.

**Tech Stack:** pnpm workspaces, Turbo, TypeScript 5.7, Fastify 5, React 19, Pixi 8, Vite 6, Prisma 6, Vitest 3.

**Source spec:** `docs/superpowers/specs/2026-04-26-glim-oss-relaunch-design.md`

**Scope:** This plan covers spec implementation sequence item #1 only. Subsequent items (Prisma migration, bundle format, Phaser 4 player-web, Colyseus multiplayer, demo levels repo, OSS scaffolding) are separate plans.

---

## Pre-flight notes

- The user works directly on `main` (per project memory) — no worktrees, no feature branches.
- Hard cutover is preferred over backwards-compatibility shims (per project memory). Local DB and MinIO bucket will be renamed, which destroys existing local data. The user should accept this or back up first.
- The working tree currently has uncommitted modifications to several editor and route files. These must be committed (or stashed) before this refactor begins; the refactor must start from a clean working tree to keep the rename diff legible.

---

## Task 1: Pre-flight verification

**Files:**
- No file changes. Read-only checks.

- [ ] **Step 1: Verify working tree is clean**

Run:

```bash
git status --short
```

Expected: empty output. If output is non-empty, the user must first commit or stash the existing changes before continuing. Do not proceed if there are uncommitted modifications.

- [ ] **Step 2: Verify pnpm is the active package manager**

Run:

```bash
pnpm --version
```

Expected: a version number (e.g. `9.x.x` or higher). If `pnpm: command not found`, install with `npm install -g pnpm` first.

- [ ] **Step 3: Establish baseline — build and tests must pass on the current code**

Run:

```bash
pnpm install
pnpm build
pnpm test
```

Expected: all three commands exit 0. If any fails on the current `embers-of-life` codebase, stop — fix the existing breakage before refactoring (refactor must not be conflated with bug fixes).

- [ ] **Step 4: Note the current baseline commit**

Run:

```bash
git log -1 --oneline
```

Record this hash. If something goes wrong mid-refactor, this is the rollback point.

---

## Task 2: Create empty `@playglim/engine` package

**Files:**
- Create: `packages/engine/package.json`
- Create: `packages/engine/tsconfig.json`
- Create: `packages/engine/src/index.ts`

This package is empty initially. It exists so subsequent plans can incrementally extract code from `editor-web` into shared engine primitives. Adding it now establishes the structure.

- [ ] **Step 1: Create the package directory and package.json**

Run:

```bash
mkdir -p packages/engine/src
```

Create `packages/engine/package.json` with this content:

```json
{
  "name": "@playglim/engine",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch"
  },
  "devDependencies": {
    "typescript": "^5.7"
  }
}
```

- [ ] **Step 2: Create tsconfig.json**

Create `packages/engine/tsconfig.json` mirroring the shared package's config (composite project for incremental builds):

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "composite": true,
    "declaration": true,
    "declarationMap": true
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: Create empty entry point**

Create `packages/engine/src/index.ts` with this content:

```ts
// @playglim/engine — 2D rendering primitives, asset loading, viewport.
// Populated incrementally as code is extracted from editor-web.
export {};
```

- [ ] **Step 4: Verify the package builds**

Run:

```bash
pnpm install
pnpm --filter @playglim/engine build
```

Expected: exit 0, produces `packages/engine/dist/index.js` and `index.d.ts`.

- [ ] **Step 5: Commit**

```bash
git add packages/engine
git commit -m "chore(engine): scaffold empty @playglim/engine package"
```

---

## Task 3: Create empty `@playglim/game-core` package

**Files:**
- Create: `packages/game-core/package.json`
- Create: `packages/game-core/tsconfig.json`
- Create: `packages/game-core/src/index.ts`

- [ ] **Step 1: Create the package directory**

Run:

```bash
mkdir -p packages/game-core/src
```

- [ ] **Step 2: Create package.json**

Create `packages/game-core/package.json`:

```json
{
  "name": "@playglim/game-core",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "scripts": {
    "build": "tsc",
    "dev": "tsc --watch"
  },
  "devDependencies": {
    "typescript": "^5.7"
  }
}
```

- [ ] **Step 3: Create tsconfig.json**

Create `packages/game-core/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "composite": true,
    "declaration": true,
    "declarationMap": true
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 4: Create empty entry point**

Create `packages/game-core/src/index.ts`:

```ts
// @playglim/game-core — game logic: character controller, entities, win conditions.
// Framework-agnostic, runs in browser AND in node.
export {};
```

- [ ] **Step 5: Verify build**

Run:

```bash
pnpm install
pnpm --filter @playglim/game-core build
```

Expected: exit 0, produces `dist/index.js` and `dist/index.d.ts`.

- [ ] **Step 6: Commit**

```bash
git add packages/game-core
git commit -m "chore(game-core): scaffold empty @playglim/game-core package"
```

---

## Task 4: Create empty `@playglim/player-web` package

**Files:**
- Create: `packages/player-web/package.json`
- Create: `packages/player-web/tsconfig.json`
- Create: `packages/player-web/index.html`
- Create: `packages/player-web/src/main.ts`
- Create: `packages/player-web/vite.config.ts`

- [ ] **Step 1: Create directory structure**

Run:

```bash
mkdir -p packages/player-web/src
```

- [ ] **Step 2: Create package.json**

Create `packages/player-web/package.json`:

```json
{
  "name": "@playglim/player-web",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  },
  "dependencies": {},
  "devDependencies": {
    "typescript": "^5.7",
    "vite": "^6"
  }
}
```

Phaser, Colyseus client, and shared/engine/game-core dependencies will be added in subsequent plans.

- [ ] **Step 3: Create tsconfig.json**

Create `packages/player-web/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "lib": ["ES2022", "DOM"],
    "moduleResolution": "bundler",
    "noEmit": true
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 4: Create index.html**

Create `packages/player-web/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Glim — Play</title>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 5: Create entry point**

Create `packages/player-web/src/main.ts`:

```ts
// @playglim/player-web — game runtime. Phaser 4 setup added in Plan #3.
const app = document.getElementById('app');
if (app) {
  app.textContent = 'Glim player runtime — coming soon.';
}
```

- [ ] **Step 6: Create vite.config.ts**

Create `packages/player-web/vite.config.ts`:

```ts
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5174,
  },
});
```

Note: editor-web uses port 5173 (Vite default). player-web uses 5174 to allow both running concurrently.

- [ ] **Step 7: Verify build**

Run:

```bash
pnpm install
pnpm --filter @playglim/player-web build
```

Expected: exit 0, produces `dist/` directory with built static files.

- [ ] **Step 8: Commit**

```bash
git add packages/player-web
git commit -m "chore(player-web): scaffold empty @playglim/player-web package"
```

---

## Task 5: Atomic rename of existing packages and all import sites

This is the largest task. It performs the rename in a single commit so no intermediate state is half-renamed and broken.

**Files:**
- Modify: `packages/shared/package.json`
- Modify: `packages/backend/package.json`
- Modify: `packages/frontend/package.json`
- Rename: `packages/backend` → `packages/server`
- Rename: `packages/frontend` → `packages/editor-web`
- Modify: every `.ts`, `.tsx`, `.json` file under `packages/` containing `@embers/`

- [ ] **Step 1: Rename `packages/backend` to `packages/server`**

Run:

```bash
git mv packages/backend packages/server
```

Then update `packages/server/package.json` — change the `name` field:

```json
{
  "name": "@playglim/server",
  ...
}
```

- [ ] **Step 2: Update `packages/server/Dockerfile` references**

If `packages/server/Dockerfile` references `packages/backend` or `@embers/backend`, update to the new paths and names. Run:

```bash
grep -n "embers\|backend" packages/server/Dockerfile
```

For each match, replace appropriately. Specifically:

- `packages/backend` → `packages/server`
- `@embers/backend` → `@playglim/server`
- `@embers/shared` → `@playglim/shared`

- [ ] **Step 3: Rename `packages/frontend` to `packages/editor-web`**

Run:

```bash
git mv packages/frontend packages/editor-web
```

Then update `packages/editor-web/package.json` — change the `name` field:

```json
{
  "name": "@playglim/editor-web",
  ...
}
```

Also change the `dependencies` entry:

```json
"dependencies": {
  "@playglim/shared": "*",
  ...
}
```

- [ ] **Step 4: Update `packages/editor-web/Dockerfile` references**

Run:

```bash
grep -n "embers\|frontend" packages/editor-web/Dockerfile
```

For each match, replace:

- `packages/frontend` → `packages/editor-web`
- `@embers/frontend` → `@playglim/editor-web`
- `@embers/shared` → `@playglim/shared`

- [ ] **Step 5: Update `packages/editor-web/index.html` title**

Edit `packages/editor-web/index.html` and change the `<title>` to `Glim — Editor` (or similar — current title likely says "Embers" or generic Vite default).

- [ ] **Step 6: Rename `@embers/shared` package**

Edit `packages/shared/package.json` — change the `name` field:

```json
{
  "name": "@playglim/shared",
  ...
}
```

- [ ] **Step 7: Update all `@embers/` import references throughout the codebase**

Run a verification grep first:

```bash
grep -rl "@embers/" packages/ --include="*.ts" --include="*.tsx" --include="*.json"
```

Expected output: list of around 24 files (verified during planning). For each file, replace `@embers/` with `@playglim/`.

The fastest approach is sed (BSD sed on macOS, no `-i` argument needed differently):

```bash
grep -rl "@embers/" packages/ --include="*.ts" --include="*.tsx" --include="*.json" \
  | xargs sed -i '' 's|@embers/|@playglim/|g'
```

Then re-run the grep to confirm zero remaining matches:

```bash
grep -r "@embers/" packages/ --include="*.ts" --include="*.tsx" --include="*.json"
```

Expected: empty output.

- [ ] **Step 8: Update root `package.json`**

Edit `package.json` at repo root. The current `name` is `embers-of-life`. Change to:

```json
{
  "name": "glim",
  ...
}
```

The `workspaces` field can stay; pnpm uses `pnpm-workspace.yaml` (which already lists `packages/*` and needs no change).

- [ ] **Step 9: Reinstall dependencies after rename**

Run:

```bash
pnpm install
```

Expected: pnpm reconciles the new package names and updates the lockfile. No errors.

- [ ] **Step 10: Build the entire workspace**

Run:

```bash
pnpm build
```

Expected: exit 0. All packages build successfully under their new names.

If TypeScript errors appear about missing types from `@playglim/shared`, check that `packages/shared/dist/` was regenerated; if not, run `pnpm --filter @playglim/shared build` first.

- [ ] **Step 11: Run all tests**

Run:

```bash
pnpm test
```

Expected: all tests pass (same suite as before the refactor; rename should not change behavior).

- [ ] **Step 12: Commit the atomic rename**

```bash
git add -A
git commit -m "chore: rename @embers/* packages to @playglim/* and split into editor-web/server"
```

---

## Task 6: Update `docker-compose.yml`

Service names, environment variables, and volume references that mention "embers" must be updated to "glim".

**Files:**
- Modify: `docker-compose.yml`

- [ ] **Step 1: Update service names and DB/bucket names**

Edit `docker-compose.yml`:

- Service `backend` → `server` (also update `depends_on` references in the `frontend`/`editor` service)
- Service `frontend` → `editor-web`
- `POSTGRES_DB: embers` → `POSTGRES_DB: glim`
- `DATABASE_URL: postgresql://...:5432/embers` → `...:5432/glim`
- `MINIO_BUCKET: embers-tiles` → `MINIO_BUCKET: glim-tiles`
- `dockerfile: packages/backend/Dockerfile` → `packages/server/Dockerfile`
- `dockerfile: packages/frontend/Dockerfile` → `packages/editor-web/Dockerfile`

The full updated `services` block should look like (DB and bucket renames are hard cutovers; existing local data is destroyed):

```yaml
services:
  postgres:
    image: postgres:17
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: glim
    ports:
      - "5433:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 5s
      retries: 5

  minio:
    image: minio/minio:latest
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin
    ports:
      - "9000:9000"
      - "9001:9001"
    volumes:
      - miniodata:/data
    healthcheck:
      test: ["CMD", "mc", "ready", "local"]
      interval: 5s
      timeout: 5s
      retries: 5

  server:
    build:
      context: .
      dockerfile: packages/server/Dockerfile
    ports:
      - "3001:3001"
    environment:
      DATABASE_URL: postgresql://postgres:postgres@postgres:5432/glim
      MINIO_ENDPOINT: minio
      MINIO_PORT: "9000"
      MINIO_ACCESS_KEY: minioadmin
      MINIO_SECRET_KEY: minioadmin
      MINIO_BUCKET: glim-tiles
      SETTINGS_ENCRYPTION_KEY: ${SETTINGS_ENCRYPTION_KEY:?SETTINGS_ENCRYPTION_KEY is required - generate with: openssl rand -base64 32}
      PORT: "3001"
    depends_on:
      postgres:
        condition: service_healthy
      minio:
        condition: service_healthy

  editor-web:
    build:
      context: .
      dockerfile: packages/editor-web/Dockerfile
    ports:
      - "8080:80"
    depends_on:
      - server

volumes:
  pgdata:
  miniodata:
```

- [ ] **Step 2: Recreate the local Postgres volume so the new DB name takes effect**

Because the Postgres data volume retains the old `embers` database, simply changing `POSTGRES_DB` does not create the new one. Wipe the volume:

```bash
docker compose down -v
```

Expected: containers stop, volumes `pgdata` and `miniodata` are removed. Local data is destroyed (this is the hard cutover).

- [ ] **Step 3: Bring the stack up under the new names**

Run:

```bash
docker compose up -d postgres minio
```

Wait for both to become healthy:

```bash
docker compose ps
```

Expected: both `postgres` and `minio` show `(healthy)` after a few seconds.

- [ ] **Step 4: Run Prisma migrations against the new DB**

```bash
cd packages/server
pnpm prisma migrate deploy
cd ../..
```

Expected: migrations apply cleanly to the empty `glim` database.

- [ ] **Step 5: Smoke test the dev server**

In one terminal:

```bash
pnpm --filter @playglim/server dev
```

In another:

```bash
pnpm --filter @playglim/editor-web dev
```

Open `http://localhost:5173` in a browser. Verify the editor loads (will be empty since DB is fresh). Open `http://localhost:3001/api/health` — should return `{"status":"ok"}`.

- [ ] **Step 6: Commit**

```bash
git add docker-compose.yml
git commit -m "chore(infra): rename docker services, db, and bucket to glim"
```

---

## Task 7: Update remaining infrastructure references

**Files:**
- Modify: `.env.example`
- Modify: `README.md` (if it references embers)
- Modify: `tsconfig.base.json` (no changes expected, but verify)
- Modify: any `.github/` workflow files (verify none exist or update)

- [ ] **Step 1: Update `.env.example`**

Read `.env.example` and replace any references to `embers` (database name, bucket name) with `glim`:

```bash
cat .env.example
```

Common substitutions:

- `embers-tiles` → `glim-tiles`
- `/embers` (in DATABASE_URL) → `/glim`

Do not change `SETTINGS_ENCRYPTION_KEY` — that is a generic secret name.

- [ ] **Step 2: Update `README.md` if it mentions embers**

```bash
grep -i embers README.md 2>/dev/null || echo "no README or no matches"
```

If matches exist, replace with `glim` / `Glim` (preserving capitalization context). If no `README.md` exists yet (likely — the spec defers proper README creation to the OSS scaffolding plan), skip this step.

- [ ] **Step 3: Search for any other lingering `embers` references**

```bash
grep -ri "embers" . --include="*.json" --include="*.yml" --include="*.yaml" --include="*.md" --include="*.ts" --include="*.tsx" --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.git
```

Review each match. Acceptable to keep:

- Anything inside `docs/superpowers/specs/` or `docs/superpowers/plans/` that references the *old* working title in historical context.
- Anything in `node_modules` or `dist` (those are excluded by the grep above).

Replace all other occurrences.

- [ ] **Step 4: Verify build still passes after these tweaks**

```bash
pnpm build
pnpm test
```

Expected: both pass.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: update .env.example and stragglers from embers to glim"
```

---

## Task 8: Final verification

**Files:** none modified. End-to-end smoke test only.

- [ ] **Step 1: Clean install from scratch**

Run:

```bash
rm -rf node_modules packages/*/node_modules packages/*/dist
pnpm install
pnpm build
```

Expected: clean install, all packages build. No errors.

- [ ] **Step 2: Run the full test suite**

```bash
pnpm test
```

Expected: all tests pass.

- [ ] **Step 3: Smoke test the development environment**

In one terminal:

```bash
docker compose up -d postgres minio
```

In another:

```bash
pnpm --filter @playglim/server dev
```

In a third:

```bash
pnpm --filter @playglim/editor-web dev
```

Open `http://localhost:5173`. Verify:

- The editor page loads.
- Browser console has no errors related to missing modules or `@embers` imports.
- Going to `http://localhost:3001/api/health` returns `{"status":"ok"}`.

- [ ] **Step 4: Verify no stale `@embers` references remain**

```bash
grep -r "@embers" packages/ --include="*.ts" --include="*.tsx" --include="*.json" 2>&1
```

Expected: empty output.

```bash
grep -ri "embers" docker-compose.yml .env.example 2>&1
```

Expected: empty output.

- [ ] **Step 5: Verify the new package structure exists**

```bash
ls packages/
```

Expected output (alphabetical):

```
editor-web
engine
game-core
player-web
server
shared
```

- [ ] **Step 6: Final commit if any drift was found**

If any of the verification steps above produced unexpected output and required fixes, commit the fixes:

```bash
git add -A
git commit -m "chore: final cleanup after refactor"
```

If no drift was found, no commit is needed.

---

## Done criteria

The refactor is complete when all of these are true:

1. `packages/` contains exactly six directories: `editor-web`, `engine`, `game-core`, `player-web`, `server`, `shared`.
2. No `@embers/*` imports anywhere in `packages/` (`grep -r "@embers" packages/` returns nothing).
3. `docker-compose.yml` has `glim` as DB name, `glim-tiles` as bucket, and services named `server` and `editor-web`.
4. `pnpm install`, `pnpm build`, and `pnpm test` all exit 0 from a clean checkout.
5. The dev server starts and serves the editor at `http://localhost:5173`.
6. `http://localhost:3001/api/health` returns `{"status":"ok"}`.
7. All commits are on `main` (not in a feature branch).

Once these are satisfied, the next plan (Plan #2 — Prisma migration for new Level fields, EXIT collision type, and Tile.layer) can begin.
</content>
</invoke>