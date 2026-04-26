# Glim Prisma Schema Evolution Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Evolve the Prisma schema to add the new fields the Glim spec requires for level metadata, gameplay objectives, and parallax-style depth layering. One Prisma migration covers all changes; existing data migrates with sensible defaults; tests are extended where the new fields touch route behavior.

**Architecture:** Single additive migration (no destructive changes). All new fields have defaults so existing rows remain valid. The new `EXIT` enum value joins the existing `CollisionType` set. The new `TileLayer` enum is introduced alongside a `layer` column on `Tile` defaulting to `GAME`. Type definitions in `@playglim/shared` mirror the schema so frontend and backend share one source of truth.

**Tech Stack:** Prisma 6, PostgreSQL 17, TypeScript 5.7, Vitest 3.

**Source spec:** `docs/superpowers/specs/2026-04-26-glim-oss-relaunch-design.md` (sections "Data model" and "Schema changes (Prisma)").

---

## Pre-flight notes

- The user works directly on `main` (per project memory). No worktrees.
- The Glim docker stack must be running (`docker compose up -d postgres minio`) to apply and test migrations against a real database.
- Hard cutover preferred (per project memory). For this plan that means: no fallback code paths for old-shape rows, no compat aliases. Defaults handle backfill cleanly.

---

## Task 1: Pre-flight verification

**Files:** No file changes. Read-only checks.

- [ ] **Step 1: Verify clean working tree**

```bash
git status --short
```

Expected: empty. If non-empty, STOP and report BLOCKED.

- [ ] **Step 2: Bring up the Glim docker stack and confirm health**

```bash
docker compose up -d postgres minio
sleep 6
docker compose ps
```

Expected: `glim-postgres-1` and `glim-minio-1` both `(healthy)`.

- [ ] **Step 3: Establish baseline — build and tests pass**

```bash
pnpm build
pnpm test
```

Expected: 6 packages build; 11 test files, 49 tests pass.

- [ ] **Step 4: Note baseline commit**

```bash
git log -1 --oneline
```

Record the hash as the rollback point.

---

## Task 2: Update Prisma schema

**Files:**
- Modify: `packages/server/prisma/schema.prisma`

- [ ] **Step 1: Replace the schema with the evolved version**

Read `packages/server/prisma/schema.prisma`. Replace its entire content with EXACTLY this:

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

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

enum CollisionType {
  WALL
  HAZARD
  WATER
  EXIT
}

enum TileLayer {
  BACKGROUND
  GAME
  FOREGROUND
}

model Tile {
  id        String    @id @default(uuid())
  levelId   String
  x         Float
  y         Float
  width     Int
  height    Int
  imageKey  String
  prompt    String    @db.Text
  layer     TileLayer @default(GAME)
  zIndex    Int       @default(0)
  createdAt DateTime  @default(now())
  level     Level     @relation(fields: [levelId], references: [id], onDelete: Cascade)
}

model CollisionShape {
  id       String        @id @default(uuid())
  levelId  String
  type     CollisionType
  vertices Json
  metadata Json          @default("{}")
  level    Level         @relation(fields: [levelId], references: [id], onDelete: Cascade)
}

model AiProviderCredential {
  providerId       String   @id
  apiKeyCiphertext Bytes
  apiKeyIv         Bytes
  apiKeyAuthTag    Bytes
  updatedAt        DateTime @updatedAt
}

model AiSettings {
  id              Int      @id @default(1)
  textProviderId  String?
  textModel       String?
  imageProviderId String?
  imageModel      String?
  updatedAt       DateTime @updatedAt
}
```

(Net changes vs current: add `Level.authorName`, `Level.spawnX`, `Level.spawnY`, `Level.publishedAt`, `Level.updatedAt`; add `CollisionType.EXIT`; add `TileLayer` enum and `Tile.layer` field. Everything else is identical to the current schema.)

- [ ] **Step 2: Run Prisma format to canonicalize whitespace**

```bash
cd packages/server
pnpm exec prisma format
cd ../..
```

Expected: exit 0. The file may be slightly reformatted (alignment, trailing newlines).

- [ ] **Step 3: Commit the schema change separately from the migration**

This commit is the schema-as-source-of-truth update only; the migration SQL comes in Task 3.

```bash
git add packages/server/prisma/schema.prisma
git commit -m "feat(server): extend Prisma schema with Level metadata, EXIT collision, TileLayer"
```

CRITICAL: ONE commit only.

---

## Task 3: Generate and apply the Prisma migration

**Files:**
- Create: `packages/server/prisma/migrations/<timestamp>_level_metadata_exit_layer/migration.sql`

- [ ] **Step 1: Generate the migration**

```bash
cd packages/server
pnpm exec prisma migrate dev --name level_metadata_exit_layer
cd ../..
```

Prisma will:
- Detect the schema diff
- Generate a SQL migration file under `packages/server/prisma/migrations/<timestamp>_level_metadata_exit_layer/migration.sql`
- Apply it to the local DB
- Regenerate the Prisma client into `packages/server/src/generated/prisma/`

Expected: exit 0. New migration directory exists.

If Prisma asks any interactive question (e.g., about destructive changes), STOP and report. None should be needed for this purely additive migration, but report any prompts.

- [ ] **Step 2: Inspect the generated migration SQL**

```bash
cat packages/server/prisma/migrations/*_level_metadata_exit_layer/migration.sql
```

Expected content (Prisma may use slightly different syntax — these are the changes that must be present):

- `ALTER TYPE "CollisionType" ADD VALUE 'EXIT';`
- `CREATE TYPE "TileLayer" AS ENUM ('BACKGROUND', 'GAME', 'FOREGROUND');`
- `ALTER TABLE "Level" ADD COLUMN "authorName" TEXT NOT NULL DEFAULT 'anonymous';`
- `ALTER TABLE "Level" ADD COLUMN "spawnX" DOUBLE PRECISION NOT NULL DEFAULT 0;`
- `ALTER TABLE "Level" ADD COLUMN "spawnY" DOUBLE PRECISION NOT NULL DEFAULT 0;`
- `ALTER TABLE "Level" ADD COLUMN "publishedAt" TIMESTAMP(3);` (nullable)
- `ALTER TABLE "Level" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;`
- `ALTER TABLE "Tile" ADD COLUMN "layer" "TileLayer" NOT NULL DEFAULT 'GAME';`

If any of those statements is missing, STOP and report — Prisma may have produced an unexpected diff and we need to investigate before continuing.

- [ ] **Step 3: Verify the regenerated Prisma client compiles**

```bash
pnpm --filter @playglim/server build
```

Expected: exit 0.

- [ ] **Step 4: Run the tests to make sure nothing broke**

```bash
pnpm test
```

Expected: still 11 test files, 49 tests passing. The additive migration should not break any existing tests.

If tests fail because some test setup hardcodes a Level row without the new fields, the field defaults should prevent that — but if it does happen, STOP and report so we can decide whether to update the test fixtures here or in a follow-up.

- [ ] **Step 5: Commit the migration**

```bash
git add packages/server/prisma/migrations/ packages/server/src/generated/
```

Wait — `packages/server/src/generated/` is gitignored (we did this in Plan #1). So `git add` will skip those files. Just add the migration:

```bash
git add packages/server/prisma/migrations/
git commit -m "feat(server): add Prisma migration for Level metadata, EXIT collision, TileLayer"
```

CRITICAL: ONE commit only.

---

## Task 4: Update shared type re-exports if needed

**Files:**
- Possibly modify: `packages/shared/src/types/level.ts` (if it duplicates Level fields)
- Possibly modify: `packages/shared/src/types/tile.ts` (if it duplicates Tile fields)
- Possibly modify: `packages/shared/src/types/collision-shape.ts` (if it duplicates CollisionType)
- Possibly modify: `packages/shared/src/index.ts`

The `@playglim/shared` package re-exports types via `export type { Level } from './types/level.js'` etc. These are likely manual TypeScript types that mirror the Prisma model. Whenever the schema changes, the manual mirrors must follow.

- [ ] **Step 1: Inspect current shared types**

```bash
ls packages/shared/src/types/
cat packages/shared/src/types/level.ts
cat packages/shared/src/types/tile.ts
cat packages/shared/src/types/collision-shape.ts
```

If a type already mirrors the Prisma model, update it. If a type instead imports from the generated Prisma client, no manual change is needed (the regenerated client already has the new fields).

- [ ] **Step 2: For each type that needs updating, add the new fields**

For `Level`, ensure the type includes:

```ts
authorName: string;
spawnX: number;
spawnY: number;
publishedAt: Date | null;
updatedAt: Date;
```

(In addition to existing fields.)

For `Tile`, add:

```ts
layer: 'BACKGROUND' | 'GAME' | 'FOREGROUND';
```

For `CollisionType` (if it's a string-literal union), add:

```ts
'WALL' | 'HAZARD' | 'WATER' | 'EXIT'
```

If types instead use the Prisma generated enum, those are auto-updated.

- [ ] **Step 3: Build shared and verify everything compiles**

```bash
pnpm --filter @playglim/shared build
pnpm build
```

Expected: both exit 0.

- [ ] **Step 4: Run tests**

```bash
pnpm test
```

Expected: 49 tests pass.

- [ ] **Step 5: Commit if any files were touched**

```bash
git status --short
```

If any files in `packages/shared/` were modified:

```bash
git add packages/shared/
git commit -m "feat(shared): mirror Level/Tile/CollisionType schema additions in shared types"
```

If nothing in shared needed updating (because types use the generated client directly), no commit is needed and this task is a no-op. Report DONE either way.

---

## Task 5: Final verification

**Files:** none modified. Verification only.

- [ ] **Step 1: Verify build**

```bash
pnpm build
```

Expected: 6 packages build clean.

- [ ] **Step 2: Verify tests**

```bash
pnpm test
```

Expected: 49 tests pass (no regressions).

- [ ] **Step 3: Verify migration list**

```bash
cd packages/server && pnpm exec prisma migrate status && cd ../..
```

Expected: shows the new migration as applied. No drift between schema and DB.

- [ ] **Step 4: Quick DB inspection — Level table now has new columns**

```bash
docker compose exec postgres psql -U postgres -d glim -c "\\d \"Level\"" 2>&1
```

Expected: column listing should include `authorName`, `spawnX`, `spawnY`, `publishedAt`, `updatedAt`.

```bash
docker compose exec postgres psql -U postgres -d glim -c "\\d \"Tile\"" 2>&1
```

Expected: column listing should include `layer` (TileLayer type).

```bash
docker compose exec postgres psql -U postgres -d glim -c "SELECT enum_range(NULL::\"CollisionType\")"
```

Expected: returns `{WALL,HAZARD,WATER,EXIT}`.

- [ ] **Step 5: Final commit if any drift was found**

If steps 1-4 surface anything that needed fixing, commit:

```bash
git add -A
git commit -m "chore: post-migration cleanup"
```

Otherwise no commit needed.

---

## Done criteria

The schema evolution is complete when ALL of these are true:

1. `packages/server/prisma/schema.prisma` matches the spec content from Task 2 Step 1.
2. A migration file exists under `packages/server/prisma/migrations/<timestamp>_level_metadata_exit_layer/migration.sql` containing the additive changes from Task 3 Step 2.
3. `pnpm build` and `pnpm test` exit 0 with 49/49 tests passing.
4. `prisma migrate status` reports no drift.
5. `\\d "Level"` shows `authorName`, `spawnX`, `spawnY`, `publishedAt`, `updatedAt` columns.
6. `\\d "Tile"` shows the `layer` column.
7. `enum_range(CollisionType)` includes `EXIT`.
8. All commits are on `main`.
</content>
