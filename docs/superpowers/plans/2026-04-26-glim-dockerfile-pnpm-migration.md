# Glim Dockerfile pnpm Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Migrate `packages/server/Dockerfile` and `packages/editor-web/Dockerfile` from npm to pnpm so production Docker images can actually be built. Currently both Dockerfiles use `npm ci` and copy `package-lock.json`, but the project switched to pnpm in commit `1a90b0c`; there is no `package-lock.json`. Also fix `packages/editor-web/nginx.conf` which still proxies `/api` to host `backend` (the service is now named `server`).

**Architecture:** Two-stage builds (deps → build → production) on `node:22-slim` base, install pnpm via corepack, copy `pnpm-workspace.yaml` and per-package manifests, run `pnpm install --frozen-lockfile`, build with `pnpm --filter` syntax. Production stage uses `pnpm install --prod --frozen-lockfile`. The pnpm strict node_modules layout requires copying the lockfile (`pnpm-lock.yaml`) instead of `package-lock.json`.

**Tech Stack:** Docker, node:22-slim, pnpm@10.23.0, Turbo, TypeScript, Fastify, React+Vite, nginx.

**Source spec:** Follow-up to Plan #1 (`docs/superpowers/plans/2026-04-26-glim-monorepo-refactor.md`); both Dockerfiles were left untouched in Plan #1 because the npm→pnpm migration was a pre-existing concern surfaced by code review.

---

## Pre-flight notes

- The user works directly on `main` (per project memory). No worktrees, no feature branches.
- The Glim docker stack (`glim-postgres-1`, `glim-minio-1`) is currently up on standard ports (5432, 9000-9001). Production image build can run against this stack for end-to-end verification.
- `docker compose build` for both services must succeed. We do NOT need to actually run the production images end-to-end (that requires SETTINGS_ENCRYPTION_KEY and a network setup) — building cleanly is enough proof of correctness.

---

## Task 1: Pre-flight verification

**Files:** No file changes. Read-only checks.

- [ ] **Step 1: Verify working tree is clean**

```bash
git status --short
```

Expected: empty output. If non-empty, STOP and report BLOCKED.

- [ ] **Step 2: Verify Docker daemon is responsive**

```bash
docker info >/dev/null 2>&1 && echo "docker ok" || echo "docker not responding"
```

Expected: `docker ok`. If not, STOP and report BLOCKED.

- [ ] **Step 3: Note current baseline commit**

```bash
git log -1 --oneline
```

Record the commit hash. This is the rollback point.

- [ ] **Step 4: Confirm both Dockerfiles currently use npm (the bug we are fixing)**

```bash
grep -n "npm ci\|package-lock.json" packages/server/Dockerfile packages/editor-web/Dockerfile
```

Expected: at least 4 matches across the two files (the npm references). This confirms we're starting from the broken state.

---

## Task 2: Migrate `packages/server/Dockerfile` to pnpm

**Files:**
- Modify: `packages/server/Dockerfile`

The new Dockerfile must:
1. Install pnpm via corepack in the base stage.
2. Copy `pnpm-lock.yaml` and `pnpm-workspace.yaml` instead of `package-lock.json`.
3. Use `pnpm install --frozen-lockfile` for deps.
4. Use `pnpm --filter @playglim/shared build` for the shared package build.
5. Use `pnpm --filter @playglim/server exec prisma generate` for Prisma client generation.
6. Production stage: `pnpm install --prod --frozen-lockfile` and re-generate Prisma in the production tree.

- [ ] **Step 1: Replace the file with the new pnpm-based version**

Write `packages/server/Dockerfile` with EXACTLY this content:

```dockerfile
FROM node:22-slim AS base
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@10.23.0 --activate
WORKDIR /app

# --- deps stage: install all workspace dependencies ---
FROM base AS deps
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
# editor-web not needed for server build, but pnpm workspaces expects all referenced packages
COPY packages/editor-web/package.json packages/editor-web/
COPY packages/engine/package.json packages/engine/
COPY packages/game-core/package.json packages/game-core/
COPY packages/player-web/package.json packages/player-web/
RUN pnpm install --frozen-lockfile

# --- build stage: build shared + generate prisma ---
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/server/ packages/server/
# Build shared first (server depends on it)
RUN pnpm --filter @playglim/shared build
# Generate Prisma client
RUN pnpm --filter @playglim/server exec prisma generate
# Server runs via tsx at runtime (no tsc build needed)

# --- production stage ---
FROM base AS production
ENV NODE_ENV=production

COPY --from=build /app/pnpm-workspace.yaml /app/pnpm-lock.yaml /app/package.json ./
COPY --from=build /app/packages/shared/package.json packages/shared/
COPY --from=build /app/packages/server/package.json packages/server/
COPY --from=build /app/packages/editor-web/package.json packages/editor-web/
COPY --from=build /app/packages/engine/package.json packages/engine/
COPY --from=build /app/packages/game-core/package.json packages/game-core/
COPY --from=build /app/packages/player-web/package.json packages/player-web/

RUN pnpm install --prod --frozen-lockfile

# Copy built shared package
COPY --from=build /app/packages/shared/dist/ packages/shared/dist/
COPY --from=build /app/packages/shared/src/ packages/shared/src/

# Copy server source + prisma schema
COPY --from=build /app/packages/server/src/ packages/server/src/
COPY --from=build /app/packages/server/prisma/ packages/server/prisma/

# Re-generate Prisma client in production node_modules
RUN pnpm --filter @playglim/server exec prisma generate

EXPOSE 3001

# Entrypoint script handles migration + start
COPY packages/server/docker-entrypoint.sh packages/server/
RUN chmod +x packages/server/docker-entrypoint.sh

CMD ["packages/server/docker-entrypoint.sh"]
```

- [ ] **Step 2: Update `packages/server/docker-entrypoint.sh` to use pnpm**

Read the current file. It currently uses `npx`. Update to use `pnpm exec` consistently.

Read `packages/server/docker-entrypoint.sh`. Replace the entire content with EXACTLY this:

```sh
#!/bin/sh
set -e

echo "Running Prisma migrations..."
cd packages/server
pnpm exec prisma migrate deploy
cd /app

echo "Starting backend server..."
exec pnpm --filter @playglim/server exec tsx src/server.ts
```

- [ ] **Step 3: Build the server image**

```bash
docker compose build server
```

Expected: build completes successfully (exit 0). Capture any errors.

If the build fails on missing files, dependency resolution, or pnpm errors, STOP and report BLOCKED with the failure output.

- [ ] **Step 4: Commit (only after build succeeds)**

```bash
git add packages/server/Dockerfile packages/server/docker-entrypoint.sh
git commit -m "build(server): migrate Dockerfile from npm to pnpm"
```

CRITICAL: ONE commit only. No duplicates.

---

## Task 3: Migrate `packages/editor-web/Dockerfile` to pnpm and fix nginx proxy

**Files:**
- Modify: `packages/editor-web/Dockerfile`
- Modify: `packages/editor-web/nginx.conf`

- [ ] **Step 1: Replace `packages/editor-web/Dockerfile` with the new pnpm-based version**

Write `packages/editor-web/Dockerfile` with EXACTLY this content:

```dockerfile
FROM node:22-slim AS base
RUN corepack enable && corepack prepare pnpm@10.23.0 --activate
WORKDIR /app

# --- deps stage ---
FROM base AS deps
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/editor-web/package.json packages/editor-web/
COPY packages/server/package.json packages/server/
COPY packages/engine/package.json packages/engine/
COPY packages/game-core/package.json packages/game-core/
COPY packages/player-web/package.json packages/player-web/
RUN pnpm install --frozen-lockfile

# --- build stage ---
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/editor-web/ packages/editor-web/
# Build shared first
RUN pnpm --filter @playglim/shared build
# Build editor-web (tsc -b && vite build)
RUN pnpm --filter @playglim/editor-web build

# --- serve stage: nginx for static files ---
FROM nginx:alpine AS production

COPY packages/editor-web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/editor-web/dist/ /usr/share/nginx/html/

EXPOSE 80
```

- [ ] **Step 2: Fix `nginx.conf` to proxy to `server`, not `backend`**

Read `packages/editor-web/nginx.conf`. The `proxy_pass http://backend:3001;` line refers to the OLD docker service name. Change `backend` to `server`:

Edit `packages/editor-web/nginx.conf`, replace:
```
        proxy_pass http://backend:3001;
```

With:
```
        proxy_pass http://server:3001;
```

(Just that one line. Keep everything else identical.)

- [ ] **Step 3: Build the editor-web image**

```bash
docker compose build editor-web
```

Expected: build completes successfully. Capture errors.

If the build fails, STOP and report BLOCKED with the failure output.

- [ ] **Step 4: Commit (only after build succeeds)**

```bash
git add packages/editor-web/Dockerfile packages/editor-web/nginx.conf
git commit -m "build(editor-web): migrate Dockerfile from npm to pnpm and fix nginx proxy target"
```

CRITICAL: ONE commit only.

---

## Task 4: End-to-end verification

**Files:** none modified. Verification only.

- [ ] **Step 1: Build both images cleanly from scratch**

```bash
docker compose build --no-cache server editor-web
```

Expected: both build successfully (exit 0). The `--no-cache` ensures we test the full pipeline without partial caching from prior runs.

If either fails, STOP and report BLOCKED.

- [ ] **Step 2: Verify the built server image starts**

Bring up the full stack briefly. The host `.env` already has `SETTINGS_ENCRYPTION_KEY` set, so docker compose can start the server.

```bash
docker compose up -d
sleep 10
docker compose ps
```

Expected: all four services (`postgres`, `minio`, `server`, `editor-web`) are running. `server` should be `(healthy)` (or at least running without restarts).

- [ ] **Step 3: Smoke test the server's health endpoint via the running container**

```bash
docker compose exec server wget -qO- http://localhost:3001/api/health 2>&1 || \
  curl -s http://localhost:3001/api/health
```

Expected: `{"status":"ok"}` or similar.

If the server fails, capture `docker compose logs server` and report.

- [ ] **Step 4: Smoke test the editor-web nginx proxies to the server**

```bash
curl -s http://localhost:8080/api/health
```

Expected: `{"status":"ok"}` (nginx in editor-web container proxied the call to the server container).

If the proxy fails, capture `docker compose logs editor-web` and report.

- [ ] **Step 5: Tear down**

```bash
docker compose down
```

This is a clean tear-down. We do NOT pass `-v` because the database and bucket should persist for normal local dev.

- [ ] **Step 6: Final commit if any cleanup was needed**

If you had to fix anything during verification, commit it:

```bash
git add -A
git commit -m "chore: post-verification cleanup"
```

If nothing needed fixing, no commit is needed.

---

## Done criteria

The migration is complete when ALL of these are true:

1. `packages/server/Dockerfile` and `packages/editor-web/Dockerfile` both use pnpm (`grep -l "npm ci" packages/*/Dockerfile` returns nothing).
2. Neither references `package-lock.json` (`grep -l "package-lock.json" packages/*/Dockerfile` returns nothing).
3. `docker compose build server` succeeds.
4. `docker compose build editor-web` succeeds.
5. `docker compose up -d` brings up all four services.
6. `curl http://localhost:8080/api/health` returns `{"status":"ok"}` (proves nginx → server proxy works).
7. `packages/editor-web/nginx.conf` proxies to `server:3001`, not `backend:3001`.
8. All commits are on `main`.
</content>
</invoke>