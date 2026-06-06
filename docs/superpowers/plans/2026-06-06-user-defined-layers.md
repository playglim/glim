# User-Defined Layers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the fixed BACKGROUND/GAME/FOREGROUND tile layer enum with user-defined, named, ordered layers carrying opacity and parallax; tiles, collisions, and spawn all reference a layer; physics only activates the spawn layer's collisions.

**Architecture:** New Prisma `Layer` entity; `Tile.layerId`, `CollisionShape.layerId`, `Level.spawnLayerId` FKs; level file format v2 (hard cutover, v1 rejected); a single Layers panel in the editor side panel replaces both the BG/Game/FG switcher and the old visibility panel; per-layer pixi containers in the editor and per-layer Phaser containers (alpha + scrollFactor) in the player.

**Tech Stack:** Prisma 6 + PostgreSQL 17, Fastify, zod, zustand, pixi.js 8, Phaser, vitest.

**Spec:** `docs/superpowers/specs/2026-06-06-user-defined-layers-design.md`

---

## Ground rules for every task

- Work directly on `main`. Commit ONLY the files your task touches (always `git add <explicit paths>`). The working tree contains unrelated uncommitted changes (docker-compose.override.yml, several editor-web components, server AI providers, some server tests) — NEVER `git add -A` or `git add .`.
- No emoji anywhere, including commit messages.
- Postgres must be running for Prisma and server tests: `docker compose up -d postgres` from the repo root (DB is `postgresql://postgres:...@localhost:5433/glim`, already in `packages/server/.env`).
- Run commands from the repo root unless stated otherwise.
- After changing `packages/shared`, rebuild it so dependents see new types: `pnpm --filter @playglim/shared build`.

---

### Task 1: Prisma schema and migration

**Files:**
- Modify: `packages/server/prisma/schema.prisma`
- Create: `packages/server/prisma/migrations/<timestamp>_user_defined_layers/migration.sql` (via prisma, then hand-edited)

- [ ] **Step 1: Update the Prisma schema**

In `packages/server/prisma/schema.prisma`:

1. Delete the `enum TileLayer { ... }` block entirely.
2. Replace the `Level`, `Tile`, `CollisionShape` models with:

```prisma
model Level {
  id              String           @id @default(uuid())
  name            String
  authorName      String           @default("anonymous")
  stylePrompt     String           @default("") @db.Text
  themePrompt     String           @default("") @db.Text
  spawnX          Float            @default(0)
  spawnY          Float            @default(0)
  spawnLayerId    String?
  publishedAt     DateTime?
  createdAt       DateTime         @default(now())
  updatedAt       DateTime         @updatedAt
  layers          Layer[]
  tiles           Tile[]
  collisionShapes CollisionShape[]
}

model Layer {
  id              String           @id @default(uuid())
  levelId         String
  name            String
  order           Int
  opacity         Float            @default(1)
  parallax        Float            @default(1)
  level           Level            @relation(fields: [levelId], references: [id], onDelete: Cascade)
  tiles           Tile[]
  collisionShapes CollisionShape[]
}

model Tile {
  id        String   @id @default(uuid())
  levelId   String
  layerId   String
  x         Float
  y         Float
  width     Int
  height    Int
  imageKey  String
  prompt    String   @db.Text
  zIndex    Int      @default(0)
  createdAt DateTime @default(now())
  level     Level    @relation(fields: [levelId], references: [id], onDelete: Cascade)
  layer     Layer    @relation(fields: [layerId], references: [id], onDelete: Cascade)
}

model CollisionShape {
  id       String        @id @default(uuid())
  levelId  String
  layerId  String
  type     CollisionType
  vertices Json
  metadata Json          @default("{}")
  level    Level         @relation(fields: [levelId], references: [id], onDelete: Cascade)
  layer    Layer         @relation(fields: [layerId], references: [id], onDelete: Cascade)
}
```

Keep `CollisionType`, `AiProviderCredential`, `AiSettings` unchanged.

- [ ] **Step 2: Create the migration without applying it**

Run from `packages/server`:
```bash
pnpm exec prisma migrate dev --create-only --name user_defined_layers
```
Expected: a new folder under `prisma/migrations/` containing a draft `migration.sql`.

- [ ] **Step 3: Replace the generated migration.sql with a data-preserving version**

Overwrite the generated `migration.sql` with exactly:

```sql
-- Create Layer table
CREATE TABLE "Layer" (
    "id" TEXT NOT NULL,
    "levelId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "opacity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "parallax" DOUBLE PRECISION NOT NULL DEFAULT 1,
    CONSTRAINT "Layer_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Layer" ADD CONSTRAINT "Layer_levelId_fkey"
    FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Level" ADD COLUMN "spawnLayerId" TEXT;
ALTER TABLE "Tile" ADD COLUMN "layerId" TEXT;
ALTER TABLE "CollisionShape" ADD COLUMN "layerId" TEXT;

-- Every level gets a Main layer (order 1, between Background 0 and Foreground 2)
INSERT INTO "Layer" ("id", "levelId", "name", "order")
SELECT gen_random_uuid(), l."id", 'Main', 1 FROM "Level" l;

-- Background / Foreground only for levels that actually used them
INSERT INTO "Layer" ("id", "levelId", "name", "order")
SELECT gen_random_uuid(), t."levelId", 'Background', 0
FROM "Tile" t WHERE t."layer" = 'BACKGROUND' GROUP BY t."levelId";

INSERT INTO "Layer" ("id", "levelId", "name", "order")
SELECT gen_random_uuid(), t."levelId", 'Foreground', 2
FROM "Tile" t WHERE t."layer" = 'FOREGROUND' GROUP BY t."levelId";

-- Repoint tiles to their layer
UPDATE "Tile" t SET "layerId" = ly."id"
FROM "Layer" ly
WHERE ly."levelId" = t."levelId"
  AND ly."name" = CASE t."layer"
      WHEN 'BACKGROUND' THEN 'Background'
      WHEN 'FOREGROUND' THEN 'Foreground'
      ELSE 'Main' END;

-- Collisions and spawn attach to Main
UPDATE "CollisionShape" c SET "layerId" = ly."id"
FROM "Layer" ly WHERE ly."levelId" = c."levelId" AND ly."name" = 'Main';

UPDATE "Level" l SET "spawnLayerId" = ly."id"
FROM "Layer" ly WHERE ly."levelId" = l."id" AND ly."name" = 'Main';

-- Enforce and clean up
ALTER TABLE "Tile" ALTER COLUMN "layerId" SET NOT NULL;
ALTER TABLE "CollisionShape" ALTER COLUMN "layerId" SET NOT NULL;

ALTER TABLE "Tile" ADD CONSTRAINT "Tile_layerId_fkey"
    FOREIGN KEY ("layerId") REFERENCES "Layer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CollisionShape" ADD CONSTRAINT "CollisionShape_layerId_fkey"
    FOREIGN KEY ("layerId") REFERENCES "Layer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Tile" DROP COLUMN "layer";
DROP TYPE "TileLayer";
```

- [ ] **Step 4: Apply the migration and regenerate the client**

Run from `packages/server` (postgres must be up):
```bash
pnpm exec prisma migrate dev
```
Expected: migration applies cleanly, client regenerates into `src/generated/prisma`.

- [ ] **Step 5: Sanity-check the data migration**

```bash
docker compose exec postgres psql -U postgres -d glim -c 'SELECT count(*) FROM "Layer"; SELECT count(*) FROM "Tile" WHERE "layerId" IS NULL;'
```
Expected: Layer count >= number of levels; second count is 0 (the column is NOT NULL so this also proves the constraint).

- [ ] **Step 6: Commit**

```bash
git add packages/server/prisma/schema.prisma packages/server/prisma/migrations packages/server/src/generated
git commit -m "feat(server): layer entity replaces tile layer enum"
```
Note: only add `src/generated` if it is tracked in git (check `git ls-files packages/server/src/generated | head -1`); if untracked, skip it.

---

### Task 2: Shared types, level file format v2, converter

**Files:**
- Create: `packages/shared/src/types/layer.ts`
- Modify: `packages/shared/src/types/tile.ts`
- Modify: `packages/shared/src/types/level.ts` (add `spawnLayerId`)
- Modify: `packages/shared/src/types/level-file.ts`
- Modify: `packages/shared/src/converters/level-converter.ts`
- Modify: `packages/shared/src/index.ts`
- Test: `packages/shared/src/converters/level-converter.test.ts`

- [ ] **Step 1: Write the failing converter tests**

Rewrite `packages/shared/src/converters/level-converter.test.ts` to cover the v2 shape. Replace the whole file with:

```ts
import { describe, it, expect } from 'vitest';
import { levelToFile, fileToLevel } from './level-converter.js';
import { levelFileSchema, LEVEL_FILE_VERSION } from '../types/level-file.js';

const level = {
  id: 'level-1', name: 'Test Level', authorName: 'tester',
  stylePrompt: 'style', themePrompt: 'theme',
  spawnX: 10, spawnY: 20, spawnLayerId: 'layer-main',
  publishedAt: null, createdAt: new Date(),
} as any;

const layers = [
  { id: 'layer-bg', levelId: 'level-1', name: 'Sky', order: 0, opacity: 0.8, parallax: 0.4 },
  { id: 'layer-main', levelId: 'level-1', name: 'Main', order: 1, opacity: 1, parallax: 1 },
];

const tiles = [
  { id: 't1', levelId: 'level-1', x: 0, y: 0, width: 100, height: 100,
    imageKey: 'minio-key-abc', prompt: 'first tile', layerId: 'layer-main', zIndex: 0, createdAt: new Date() },
  { id: 't2', levelId: 'level-1', x: 100, y: 0, width: 100, height: 100,
    imageKey: 'minio-key-def', prompt: 'second tile', layerId: 'layer-bg', zIndex: 1, createdAt: new Date() },
] as any[];

const collisionShapes = [
  { id: 'c1', levelId: 'level-1', layerId: 'layer-main', type: 'WALL' as const,
    vertices: [[0, 0], [100, 0], [100, 100]] as [number, number][], metadata: {} },
];

describe('levelToFile', () => {
  it('produces a valid v2 file with layers and layer references', () => {
    const { file, assetMap } = levelToFile({ level, layers, tiles, collisionShapes });
    expect(file.version).toBe(LEVEL_FILE_VERSION);
    expect(levelFileSchema.parse(file)).toBeTruthy();
    expect(file.layers).toEqual([
      { id: 'layer-bg', name: 'Sky', order: 0, opacity: 0.8, parallax: 0.4 },
      { id: 'layer-main', name: 'Main', order: 1, opacity: 1, parallax: 1 },
    ]);
    expect(file.spawn).toEqual({ x: 10, y: 20, layerId: 'layer-main' });
    expect(file.tiles[0].layerId).toBe('layer-main');
    expect(file.collisionShapes[0].layerId).toBe('layer-main');
    expect(assetMap.get('assets/tile-001.webp')).toBe('minio-key-abc');
  });

  it('throws when the level has no spawn layer', () => {
    expect(() => levelToFile({
      level: { ...level, spawnLayerId: null }, layers, tiles, collisionShapes,
    })).toThrow(/spawn layer/i);
  });
});

describe('fileToLevel', () => {
  it('round-trips layers, tiles, collisions, and spawn layer', () => {
    const { file } = levelToFile({ level, layers, tiles, collisionShapes });
    const inputs = fileToLevel(file, (ref) => `resolved-${ref}`);
    expect(inputs.level.spawnLayerId).toBe('layer-main');
    expect(inputs.layers).toHaveLength(2);
    expect(inputs.layers[1]).toEqual({ id: 'layer-main', name: 'Main', order: 1, opacity: 1, parallax: 1 });
    expect(inputs.tiles[0].layerId).toBe('layer-main');
    expect(inputs.tiles[0].imageKey).toBe('resolved-assets/tile-001.webp');
    expect(inputs.collisionShapes[0].layerId).toBe('layer-main');
  });
});

describe('levelFileSchema', () => {
  it('rejects version 1 files', () => {
    expect(() => levelFileSchema.parse({ version: 1, name: 'x' })).toThrow();
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm --filter @playglim/shared test
```
Expected: FAIL (layerId/layers do not exist yet).

- [ ] **Step 3: Implement the shared types**

Create `packages/shared/src/types/layer.ts`:
```ts
export interface Layer {
  id: string;
  levelId: string;
  name: string;
  order: number;
  opacity: number;
  parallax: number;
}
```

Replace `packages/shared/src/types/tile.ts` with:
```ts
export interface Tile {
  id: string;
  levelId: string;
  layerId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  imageKey: string;
  prompt: string;
  zIndex: number;
  createdAt: Date;
}
```
(The `TileLayer` type is deleted.)

In `packages/shared/src/types/level.ts`, add `spawnLayerId: string | null;` after `spawnY`.

- [ ] **Step 4: Implement level file v2**

Replace `packages/shared/src/types/level-file.ts` with:
```ts
import { z } from 'zod';

export const LEVEL_FILE_VERSION = 2 as const;

const layerFileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  order: z.number().int(),
  opacity: z.number().min(0).max(1),
  parallax: z.number().min(0),
});

const tileFileSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  layerId: z.string().min(1),
  imageRef: z.string().min(1),
  prompt: z.string(),
  zIndex: z.number().int(),
});

const collisionShapeFileSchema = z.object({
  type: z.enum(['WALL', 'HAZARD', 'WATER', 'EXIT']),
  layerId: z.string().min(1),
  vertices: z.array(z.tuple([z.number(), z.number()])).min(3),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const levelFileSchema = z.object({
  version: z.literal(LEVEL_FILE_VERSION),
  name: z.string().min(1),
  author: z.string(),
  stylePrompt: z.string(),
  themePrompt: z.string(),
  layers: z.array(layerFileSchema).min(1),
  spawn: z.object({ x: z.number(), y: z.number(), layerId: z.string().min(1) }),
  tiles: z.array(tileFileSchema),
  collisionShapes: z.array(collisionShapeFileSchema),
});

export type LevelFile = z.infer<typeof levelFileSchema>;
export type LayerFile = z.infer<typeof layerFileSchema>;
export type TileFile = z.infer<typeof tileFileSchema>;
export type CollisionShapeFile = z.infer<typeof collisionShapeFileSchema>;
```

- [ ] **Step 5: Implement the converter**

Replace `packages/shared/src/converters/level-converter.ts` with:
```ts
import { LEVEL_FILE_VERSION, type LevelFile } from '../types/level-file.js';
import type { Level } from '../types/level.js';
import type { Layer } from '../types/layer.js';
import type { Tile } from '../types/tile.js';
import type { CollisionShape } from '../types/collision-shape.js';

interface LevelWithRelations {
  level: Level;
  layers: Layer[];
  tiles: Tile[];
  collisionShapes: CollisionShape[];
}

export function levelToFile(
  data: LevelWithRelations,
  assetExtension = 'webp',
): { file: LevelFile; assetMap: Map<string, string> } {
  if (!data.level.spawnLayerId) {
    throw new Error('Level has no spawn layer; cannot export');
  }

  const assetMap = new Map<string, string>();
  const tiles = data.tiles.map((tile, index) => {
    const ref = `assets/tile-${String(index + 1).padStart(3, '0')}.${assetExtension}`;
    assetMap.set(ref, tile.imageKey);
    return {
      x: tile.x,
      y: tile.y,
      width: tile.width,
      height: tile.height,
      layerId: tile.layerId,
      imageRef: ref,
      prompt: tile.prompt,
      zIndex: tile.zIndex,
    };
  });

  const file: LevelFile = {
    version: LEVEL_FILE_VERSION,
    name: data.level.name,
    author: data.level.authorName,
    stylePrompt: data.level.stylePrompt,
    themePrompt: data.level.themePrompt,
    layers: [...data.layers]
      .sort((a, b) => a.order - b.order)
      .map((l) => ({ id: l.id, name: l.name, order: l.order, opacity: l.opacity, parallax: l.parallax })),
    spawn: { x: data.level.spawnX, y: data.level.spawnY, layerId: data.level.spawnLayerId },
    tiles,
    collisionShapes: data.collisionShapes.map((cs) => ({
      type: cs.type,
      layerId: cs.layerId,
      vertices: cs.vertices as [number, number][],
      metadata: cs.metadata as Record<string, unknown>,
    })),
  };

  return { file, assetMap };
}

export interface LevelInputs {
  level: {
    name: string;
    authorName: string;
    stylePrompt: string;
    themePrompt: string;
    spawnX: number;
    spawnY: number;
    spawnLayerId: string; // file-local layer id; importers must remap
  };
  layers: Array<{ id: string; name: string; order: number; opacity: number; parallax: number }>;
  tiles: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    imageKey: string;
    prompt: string;
    layerId: string; // file-local layer id
    zIndex: number;
  }>;
  collisionShapes: Array<{
    type: 'WALL' | 'HAZARD' | 'WATER' | 'EXIT';
    layerId: string; // file-local layer id
    vertices: [number, number][];
    metadata: Record<string, unknown>;
  }>;
}

export function fileToLevel(
  file: LevelFile,
  imageKeyResolver: (imageRef: string) => string = (ref) => ref,
): LevelInputs {
  return {
    level: {
      name: file.name,
      authorName: file.author,
      stylePrompt: file.stylePrompt,
      themePrompt: file.themePrompt,
      spawnX: file.spawn.x,
      spawnY: file.spawn.y,
      spawnLayerId: file.spawn.layerId,
    },
    layers: file.layers.map((l) => ({
      id: l.id, name: l.name, order: l.order, opacity: l.opacity, parallax: l.parallax,
    })),
    tiles: file.tiles.map((t) => ({
      x: t.x,
      y: t.y,
      width: t.width,
      height: t.height,
      imageKey: imageKeyResolver(t.imageRef),
      prompt: t.prompt,
      layerId: t.layerId,
      zIndex: t.zIndex,
    })),
    collisionShapes: file.collisionShapes.map((cs) => ({
      type: cs.type,
      layerId: cs.layerId,
      vertices: cs.vertices,
      metadata: cs.metadata ?? {},
    })),
  };
}
```

- [ ] **Step 6: Update shared exports**

In `packages/shared/src/index.ts`:
- Line 2 becomes: `export type { Tile } from './types/tile.js';`
- Add after it: `export type { Layer } from './types/layer.js';`
- Line 4 becomes: `export type { LevelFile, LayerFile, TileFile, CollisionShapeFile } from './types/level-file.js';`

- [ ] **Step 7: Run tests and build**

```bash
pnpm --filter @playglim/shared test && pnpm --filter @playglim/shared build
```
Expected: all shared tests PASS, build succeeds.

- [ ] **Step 8: Commit**

```bash
git add packages/shared/src
git commit -m "feat(shared): layer type, level file v2, converter with layer references"
```

---

### Task 3: Server — default layer, layer routes, GET includes

**Files:**
- Create: `packages/server/src/routes/layers.ts`
- Modify: `packages/server/src/routes/levels.ts`
- Modify: `packages/server/src/server.ts` (register layerRoutes)
- Test: `packages/server/tests/routes/layers.test.ts` (new)
- Test: `packages/server/tests/routes/levels.test.ts`, `levels-get-one.test.ts` (expect layers)

- [ ] **Step 1: Write failing route tests**

Create `packages/server/tests/routes/layers.test.ts`:

```ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { levelRoutes } from '../../src/routes/levels.js';
import { layerRoutes } from '../../src/routes/layers.js';

const prisma = new PrismaClient();

describe('Layer routes', () => {
  const app = Fastify();
  app.decorate('prisma', prisma);
  app.register(levelRoutes);
  app.register(layerRoutes);

  let levelId: string;
  let mainLayerId: string;

  beforeAll(async () => {
    await app.ready();
    const res = await app.inject({
      method: 'POST', url: '/api/levels',
      payload: { name: 'Layer Test Level' },
    });
    const level = res.json();
    levelId = level.id;
    mainLayerId = level.spawnLayerId;
  });

  afterAll(async () => {
    await prisma.level.deleteMany({ where: { id: levelId } });
    await prisma.$disconnect();
    await app.close();
  });

  it('POST /api/levels creates a default Main layer and spawnLayerId', async () => {
    const res = await app.inject({
      method: 'POST', url: '/api/levels', payload: { name: 'Defaults' },
    });
    expect(res.statusCode).toBe(201);
    const level = res.json();
    expect(level.layers).toHaveLength(1);
    expect(level.layers[0].name).toBe('Main');
    expect(level.layers[0].order).toBe(0);
    expect(level.spawnLayerId).toBe(level.layers[0].id);
    await prisma.level.delete({ where: { id: level.id } });
  });

  it('POST /api/levels/:levelId/layers creates a layer on top', async () => {
    const res = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers`,
      payload: { name: 'Foreground' },
    });
    expect(res.statusCode).toBe(201);
    const layer = res.json();
    expect(layer.name).toBe('Foreground');
    expect(layer.order).toBe(1);
    expect(layer.opacity).toBe(1);
    expect(layer.parallax).toBe(1);
  });

  it('PATCH /api/layers/:id updates name, opacity, parallax', async () => {
    const created = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers`, payload: { name: 'Sky' },
    });
    const id = created.json().id;
    const res = await app.inject({
      method: 'PATCH', url: `/api/layers/${id}`,
      payload: { name: 'Distant Sky', opacity: 0.5, parallax: 0.3 },
    });
    expect(res.statusCode).toBe(200);
    const layer = res.json();
    expect(layer.name).toBe('Distant Sky');
    expect(layer.opacity).toBe(0.5);
    expect(layer.parallax).toBe(0.3);
  });

  it('POST /api/levels/:levelId/layers/reorder reassigns order by list index', async () => {
    const layers = (await app.inject({ method: 'GET', url: `/api/levels/${levelId}` }))
      .json().layers as Array<{ id: string }>;
    const reversed = [...layers].reverse().map((l) => l.id);
    const res = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers/reorder`,
      payload: { layerIds: reversed },
    });
    expect(res.statusCode).toBe(200);
    const updated = res.json() as Array<{ id: string; order: number }>;
    expect(updated.map((l) => l.id)).toEqual(reversed);
    expect(updated.map((l) => l.order)).toEqual(updated.map((_, i) => i));
  });

  it('rejects reorder when the id list does not match', async () => {
    const res = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers/reorder`,
      payload: { layerIds: ['nonexistent'] },
    });
    expect(res.statusCode).toBe(400);
  });

  it('DELETE /api/layers/:id refuses the spawn layer', async () => {
    const res = await app.inject({ method: 'DELETE', url: `/api/layers/${mainLayerId}` });
    expect(res.statusCode).toBe(409);
  });

  it('DELETE /api/layers/:id deletes a non-spawn layer with its content', async () => {
    const created = await app.inject({
      method: 'POST', url: `/api/levels/${levelId}/layers`, payload: { name: 'Doomed' },
    });
    const id = created.json().id;
    const res = await app.inject({ method: 'DELETE', url: `/api/layers/${id}` });
    expect(res.statusCode).toBe(204);
    expect(await prisma.layer.findUnique({ where: { id } })).toBeNull();
  });

  it('DELETE /api/layers/:id refuses the last layer', async () => {
    const lone = await app.inject({ method: 'POST', url: '/api/levels', payload: { name: 'Lone' } });
    const level = lone.json();
    // move spawn off, then it is still the last layer
    const res = await app.inject({ method: 'DELETE', url: `/api/layers/${level.layers[0].id}` });
    expect(res.statusCode).toBe(409);
    await prisma.level.delete({ where: { id: level.id } });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm --filter @playglim/server exec vitest run tests/routes/layers.test.ts
```
Expected: FAIL (`layers.js` module not found).

- [ ] **Step 3: Implement layer routes**

Create `packages/server/src/routes/layers.ts`:

```ts
import type { FastifyInstance } from 'fastify';

export async function layerRoutes(app: FastifyInstance) {
  const prisma = app.prisma;

  app.post('/api/levels/:levelId/layers', {
    schema: {
      body: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string', minLength: 1 } },
      },
    },
  }, async (request, reply) => {
    const { levelId } = request.params as { levelId: string };
    const { name } = request.body as { name: string };
    const max = await prisma.layer.aggregate({ where: { levelId }, _max: { order: true } });
    const layer = await prisma.layer.create({
      data: { levelId, name, order: (max._max.order ?? -1) + 1 },
    });
    return reply.status(201).send(layer);
  });

  app.patch('/api/layers/:id', {
    schema: {
      body: {
        type: 'object',
        properties: {
          name: { type: 'string', minLength: 1 },
          opacity: { type: 'number', minimum: 0, maximum: 1 },
          parallax: { type: 'number', minimum: 0 },
        },
        additionalProperties: false,
      },
    },
  }, async (request) => {
    const { id } = request.params as { id: string };
    const data = request.body as { name?: string; opacity?: number; parallax?: number };
    return prisma.layer.update({ where: { id }, data });
  });

  app.post('/api/levels/:levelId/layers/reorder', {
    schema: {
      body: {
        type: 'object',
        required: ['layerIds'],
        properties: {
          layerIds: { type: 'array', items: { type: 'string' }, minItems: 1 },
        },
      },
    },
  }, async (request, reply) => {
    const { levelId } = request.params as { levelId: string };
    const { layerIds } = request.body as { layerIds: string[] };

    const existing = await prisma.layer.findMany({ where: { levelId }, select: { id: true } });
    const existingIds = new Set(existing.map((l) => l.id));
    const sameSet = layerIds.length === existingIds.size && layerIds.every((id) => existingIds.has(id));
    if (!sameSet) {
      return reply.code(400).send({ error: 'layerIds must contain exactly the ids of all layers of the level' });
    }

    await prisma.$transaction(
      layerIds.map((id, index) => prisma.layer.update({ where: { id }, data: { order: index } })),
    );
    return prisma.layer.findMany({ where: { levelId }, orderBy: { order: 'asc' } });
  });

  app.delete('/api/layers/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const layer = await prisma.layer.findUnique({ where: { id } });
    if (!layer) return reply.code(404).send({ error: 'Layer not found' });

    const level = await prisma.level.findUnique({ where: { id: layer.levelId } });
    if (level?.spawnLayerId === id) {
      return reply.code(409).send({ error: 'Cannot delete the spawn layer; move the spawn first' });
    }
    const count = await prisma.layer.count({ where: { levelId: layer.levelId } });
    if (count <= 1) {
      return reply.code(409).send({ error: 'Cannot delete the last layer of a level' });
    }

    await prisma.layer.delete({ where: { id } });
    return reply.status(204).send();
  });
}
```

- [ ] **Step 4: Update level routes**

In `packages/server/src/routes/levels.ts`:

1. `POST /api/levels` handler body becomes:
```ts
const { name, stylePrompt, themePrompt } = request.body as { name: string; stylePrompt?: string; themePrompt?: string };
const created = await prisma.level.create({
  data: {
    name, stylePrompt: stylePrompt ?? '', themePrompt: themePrompt ?? '',
    layers: { create: { name: 'Main', order: 0 } },
  },
  include: { layers: true },
});
const level = await prisma.level.update({
  where: { id: created.id },
  data: { spawnLayerId: created.layers[0].id },
  include: { layers: { orderBy: { order: 'asc' } } },
});
return reply.status(201).send(level);
```

2. `GET /api/levels/:id` include becomes:
```ts
include: {
  layers: { orderBy: { order: 'asc' } },
  tiles: { orderBy: { zIndex: 'asc' } },
  collisionShapes: true,
},
```

3. `PATCH /api/levels/:id` body type gains `spawnLayerId?: string;` (passes straight through to `prisma.level.update`).

4. In `packages/server/src/server.ts`, add `import { layerRoutes } from './routes/layers.js';` next to the other route imports and `await app.register(layerRoutes);` after `collisionRoutes`.

- [ ] **Step 5: Fix existing level tests**

In `packages/server/tests/routes/levels.test.ts` and `levels-get-one.test.ts`: anywhere a created level is asserted, the response now also has `layers` and `spawnLayerId` — adjust assertions that do exact-shape comparisons. In `levels-get-one.test.ts`, if it asserts included relations, add `layers` with one "Main" entry. Read the failing assertions and update them to the new shape; do not weaken unrelated assertions.

- [ ] **Step 6: Run the server route tests for this task**

```bash
pnpm --filter @playglim/server exec vitest run tests/routes/layers.test.ts tests/routes/levels.test.ts tests/routes/levels-get-one.test.ts
```
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add packages/server/src/routes/layers.ts packages/server/src/routes/levels.ts packages/server/src/server.ts packages/server/tests/routes/layers.test.ts packages/server/tests/routes/levels.test.ts packages/server/tests/routes/levels-get-one.test.ts
git commit -m "feat(server): layer CRUD routes and default Main layer"
```

---

### Task 4: Server — collisions, generation, export/import on layers

**Files:**
- Modify: `packages/server/src/routes/collisions.ts`
- Modify: `packages/server/src/routes/generate.ts`
- Modify: `packages/server/src/routes/levels.ts` (export include, import remap)
- Modify: `packages/server/src/services/glim-bundle.service.ts`
- Test: `packages/server/tests/routes/collisions.test.ts`, `generate.test.ts`, `levels-export.test.ts`, `levels-import.test.ts`

- [ ] **Step 1: Update collision tests to require layerId**

In `packages/server/tests/routes/collisions.test.ts`: the level created in `beforeAll` now returns `spawnLayerId`; capture it as `layerId`. Add `layerId` to the POST payload and assert `body.layerId` equals it. Add one test: POST without `layerId` returns 400.

- [ ] **Step 2: Run to verify failures**

```bash
pnpm --filter @playglim/server exec vitest run tests/routes/collisions.test.ts
```
Expected: FAIL (route does not accept/require layerId yet).

- [ ] **Step 3: Implement collision route changes**

In `packages/server/src/routes/collisions.ts`, POST schema gains `layerId`:
```ts
required: ['type', 'vertices', 'layerId'],
properties: {
  type: { type: 'string', enum: ['WALL', 'HAZARD', 'WATER', 'EXIT'] },
  layerId: { type: 'string', minLength: 1 },
  vertices: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
  metadata: { type: 'object' },
},
```
and the handler destructures `layerId` and passes it to `prisma.collisionShape.create({ data: { levelId, layerId, type, vertices, metadata: ... } })`.

- [ ] **Step 4: Implement generation route change**

In `packages/server/src/routes/generate.ts` (`POST /generate/image`):
- Body type: replace `layer?: 'BACKGROUND' | 'GAME' | 'FOREGROUND';` with `layerId: string;` and destructure `layerId` instead of `layer`.
- Add `layerId: { type: 'string', minLength: 1 }` to the body schema properties and `'layerId'` to its `required` list (the schema block starts near line 140; `levelId`, `x`, `y` etc. are already required there).
- Tile creation: `layer: layer ?? 'GAME',` becomes `layerId,`.

Update `packages/server/tests/routes/generate.test.ts`: payloads gain `layerId` (use the level's `spawnLayerId` from the created level), assertions on the created tile check `layerId`. Note this file already has unrelated uncommitted modifications — edit it in place, do not revert anything.

- [ ] **Step 5: Export/import on v2**

In `packages/server/src/services/glim-bundle.service.ts`:
- `export(args)` gains `layers: Layer[]` in its parameter type and passes `layers: args.layers` to `levelToFile`. Import the `Layer` type from `@playglim/shared`.

In `packages/server/src/routes/levels.ts`:
- `GET /api/levels/:id/export`: include `layers: { orderBy: { order: 'asc' } }` in the prisma query and pass `layers: level.layers` to `app.glimBundle.export`.
- `POST /api/levels/import-url`: after `const inputs = fileToLevel(...)`, remap file-local layer ids to fresh ones:

```ts
const idMap = new Map<string, string>();
for (const layer of inputs.layers) idMap.set(layer.id, randomUUID());

const created = await prisma.level.create({
  data: {
    name: inputs.level.name,
    authorName: inputs.level.authorName,
    stylePrompt: inputs.level.stylePrompt,
    themePrompt: inputs.level.themePrompt,
    spawnX: inputs.level.spawnX,
    spawnY: inputs.level.spawnY,
    spawnLayerId: idMap.get(inputs.level.spawnLayerId),
    layers: {
      create: inputs.layers.map((l) => ({
        id: idMap.get(l.id)!, name: l.name, order: l.order, opacity: l.opacity, parallax: l.parallax,
      })),
    },
    tiles: {
      create: inputs.tiles.map((t) => ({
        x: t.x, y: t.y, width: t.width, height: t.height,
        imageKey: t.imageKey, prompt: t.prompt, zIndex: t.zIndex,
        layerId: idMap.get(t.layerId)!,
      })),
    },
    collisionShapes: {
      create: inputs.collisionShapes.map((c) => ({
        type: c.type,
        layerId: idMap.get(c.layerId)!,
        vertices: c.vertices as unknown as object,
        metadata: c.metadata as unknown as object,
      })),
    },
  },
});
```

Note: nested creates referencing `layerId` of sibling nested layers work because the layers are created in the same statement before tiles/collisions (Prisma orders relations); if Prisma rejects this, fall back to `prisma.$transaction`: create level with layers first, then `tile.createMany` / `collisionShape.createMany`, then update `spawnLayerId`.

Update `tests/routes/levels-export.test.ts` and `levels-import.test.ts`: seed data must create a layer and reference it from tiles/collisions; assertions check `file.version === 2`, `file.layers`, `file.spawn.layerId`, and after import that tiles/collisions point at newly created layer ids belonging to the new level (not the file-local ids).

- [ ] **Step 6: Run the full server suite**

```bash
pnpm --filter @playglim/server test
```
Expected: PASS. If `tests/routes/tiles.test.ts` seeds tiles directly via prisma, it now needs a `layerId` — create a layer in its setup.

- [ ] **Step 7: Commit**

```bash
git add packages/server/src/routes/collisions.ts packages/server/src/routes/generate.ts packages/server/src/routes/levels.ts packages/server/src/services/glim-bundle.service.ts packages/server/tests
git commit -m "feat(server): collisions, generation, export/import use layer references"
```

---

### Task 5: editor-web — API client and stores

**Files:**
- Modify: `packages/editor-web/src/api/client.ts`
- Modify: `packages/editor-web/src/stores/editor.store.ts`
- Modify: `packages/editor-web/src/stores/level.store.ts`
- Modify: `packages/editor-web/src/stores/generation.store.ts`
- Modify: `packages/editor-web/package.json` (add vitest)
- Test: `packages/editor-web/src/stores/editor.store.test.ts` (new)

- [ ] **Step 1: Add vitest to editor-web**

In `packages/editor-web/package.json` add `"test": "vitest run"` to scripts and `"vitest": "^3.2.4"` to devDependencies, then run `pnpm install`.

- [ ] **Step 2: Write failing store test**

Create `packages/editor-web/src/stores/editor.store.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore, layerVis } from './editor.store.js';

describe('editor store layers', () => {
  beforeEach(() => {
    useEditorStore.setState({ activeLayerId: null, layerVisibility: {} });
  });

  it('tracks the active layer id', () => {
    useEditorStore.getState().setActiveLayerId('layer-1');
    expect(useEditorStore.getState().activeLayerId).toBe('layer-1');
  });

  it('defaults all visibility channels to true', () => {
    expect(layerVis(useEditorStore.getState().layerVisibility, 'unknown'))
      .toEqual({ group: true, tiles: true, collision: true });
  });

  it('toggles group and channel visibility independently', () => {
    const s = useEditorStore.getState();
    s.toggleLayerGroupVisible('layer-1');
    s.toggleLayerChannelVisible('layer-1', 'collision');
    const vis = layerVis(useEditorStore.getState().layerVisibility, 'layer-1');
    expect(vis.group).toBe(false);
    expect(vis.tiles).toBe(true);
    expect(vis.collision).toBe(false);
  });
});
```

Run: `pnpm --filter @playglim/editor-web test` — expected FAIL.

- [ ] **Step 3: Rework editor.store.ts**

In `packages/editor-web/src/stores/editor.store.ts`:

1. Remove `import type { TileLayer } from '@playglim/shared';`.
2. Replace state fields `layerVisibility: Record<string, boolean>` and `activeTileLayer: TileLayer` (and their actions `toggleLayerVisibility`, `setActiveTileLayer`) with:

```ts
export interface LayerChannelVisibility { group: boolean; tiles: boolean; collision: boolean }

export const layerVis = (
  map: Record<string, LayerChannelVisibility>,
  layerId: string,
): LayerChannelVisibility => map[layerId] ?? { group: true, tiles: true, collision: true };
```

State/actions:
```ts
layerVisibility: Record<string, LayerChannelVisibility>;
activeLayerId: string | null;
setActiveLayerId: (id: string | null) => void;
toggleLayerGroupVisible: (layerId: string) => void;
toggleLayerChannelVisible: (layerId: string, channel: 'tiles' | 'collision') => void;
```

Implementation:
```ts
layerVisibility: {},
activeLayerId: null,
setActiveLayerId: (activeLayerId) => set({ activeLayerId }),
toggleLayerGroupVisible: (layerId) =>
  set((state) => {
    const vis = layerVis(state.layerVisibility, layerId);
    return { layerVisibility: { ...state.layerVisibility, [layerId]: { ...vis, group: !vis.group } } };
  }),
toggleLayerChannelVisible: (layerId, channel) =>
  set((state) => {
    const vis = layerVis(state.layerVisibility, layerId);
    return { layerVisibility: { ...state.layerVisibility, [layerId]: { ...vis, [channel]: !vis[channel] } } };
  }),
```

- [ ] **Step 4: Run the store test**

`pnpm --filter @playglim/editor-web test` — expected PASS.

- [ ] **Step 5: API client layer methods**

In `packages/editor-web/src/api/client.ts`:

1. Add under Levels: `getLevel: (id: string) => request<any>(`/levels/${id}`),`
2. `updateLevel` data type gains `spawnLayerId?: string;`
3. Add a Layers section:
```ts
// Layers
createLayer: (levelId: string, data: { name: string }) =>
  request<any>(`/levels/${levelId}/layers`, { method: 'POST', body: JSON.stringify(data) }),
updateLayer: (id: string, data: { name?: string; opacity?: number; parallax?: number }) =>
  request<any>(`/layers/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
reorderLayers: (levelId: string, layerIds: string[]) =>
  request<any[]>(`/levels/${levelId}/layers/reorder`, { method: 'POST', body: JSON.stringify({ layerIds }) }),
deleteLayer: (id: string) => request<void>(`/layers/${id}`, { method: 'DELETE' }),
```
4. `createCollision` data type becomes `{ type: string; vertices: [number, number][]; layerId: string }`.
5. `generateImage` data type: replace `layer?: 'BACKGROUND' | 'GAME' | 'FOREGROUND';` with `layerId: string;`.

- [ ] **Step 6: level.store.ts layer actions**

Replace `packages/editor-web/src/stores/level.store.ts` with:

```ts
import { create } from 'zustand';
import { api } from '../api/client.js';
import type { Layer } from '@playglim/shared';

interface LevelState {
  levels: any[];
  currentLevel: any | null;
  loadLevels: () => Promise<void>;
  selectLevel: (level: any) => Promise<void>;
  createLevel: (name: string, stylePrompt?: string) => Promise<void>;
  updateCurrentLevel: (data: { name?: string; stylePrompt?: string; themePrompt?: string }) => void;
  addLayer: (name: string) => Promise<Layer | null>;
  renameLayer: (id: string, name: string) => Promise<void>;
  updateLayerProps: (id: string, data: { opacity?: number; parallax?: number }) => Promise<void>;
  reorderLayers: (layerIds: string[]) => Promise<void>;
  deleteLayer: (id: string) => Promise<void>;
}

const patchLayer = (level: any, updated: any) => ({
  ...level,
  layers: level.layers.map((l: Layer) => (l.id === updated.id ? updated : l)),
});

export const useLevelStore = create<LevelState>()((set, get) => ({
  levels: [],
  currentLevel: null,
  loadLevels: async () => {
    const levels = await api.listLevels();
    set({ levels });
  },
  selectLevel: async (level) => {
    const full = await api.getLevel(level.id);
    set({ currentLevel: full });
  },
  createLevel: async (name, stylePrompt) => {
    const level = await api.createLevel({ name, stylePrompt: stylePrompt ?? '' });
    set((state) => ({ levels: [level, ...state.levels], currentLevel: level }));
  },
  updateCurrentLevel: (data) => set((state) => ({
    currentLevel: state.currentLevel ? { ...state.currentLevel, ...data } : null,
  })),

  addLayer: async (name) => {
    const level = get().currentLevel;
    if (!level) return null;
    const layer = await api.createLayer(level.id, { name });
    set({ currentLevel: { ...level, layers: [...level.layers, layer] } });
    return layer;
  },
  renameLayer: async (id, name) => {
    const updated = await api.updateLayer(id, { name });
    set((state) => ({ currentLevel: patchLayer(state.currentLevel, updated) }));
  },
  updateLayerProps: async (id, data) => {
    const updated = await api.updateLayer(id, data);
    set((state) => ({ currentLevel: patchLayer(state.currentLevel, updated) }));
  },
  reorderLayers: async (layerIds) => {
    const level = get().currentLevel;
    if (!level) return;
    const layers = await api.reorderLayers(level.id, layerIds);
    set({ currentLevel: { ...level, layers } });
  },
  deleteLayer: async (id) => {
    const level = get().currentLevel;
    if (!level) return;
    await api.deleteLayer(id);
    set({ currentLevel: { ...level, layers: level.layers.filter((l: Layer) => l.id !== id) } });
  },
}));
```

Check callers of `selectLevel` (grep `selectLevel`) — it is now async; callers that ignore the promise keep working, but add `void` where lint requires.

- [ ] **Step 7: generation.store.ts uses activeLayerId**

In `generateImage`, replace:
```ts
const layer = useEditorStore.getState().activeTileLayer;
```
with:
```ts
const layerId = useEditorStore.getState().activeLayerId;
if (!layerId) throw new Error('No active layer selected');
```
and pass `layerId` (instead of `layer`) to `api.generateImage`.

- [ ] **Step 8: Typecheck and test**

```bash
pnpm --filter @playglim/editor-web test
pnpm --filter @playglim/editor-web exec tsc -b --noEmit 2>/dev/null || pnpm --filter @playglim/editor-web exec tsc -b
```
Expected: store tests PASS. Typecheck will still FAIL in `LeftToolbar.tsx`, `LayerPanel.tsx`, `App.tsx`, `EditorApp` wiring — those are Tasks 6 and 7; only confirm there are no errors in the files this task touched.

- [ ] **Step 9: Commit**

```bash
git add packages/editor-web/src/api/client.ts packages/editor-web/src/stores packages/editor-web/package.json pnpm-lock.yaml
git commit -m "feat(editor-web): layer api client and stores"
```

---### Task 6: editor-web — Layers panel UI

**Files:**
- Create: `packages/editor-web/src/components/LayersPanel.tsx`
- Delete: `packages/editor-web/src/components/LayerPanel.tsx`
- Modify: `packages/editor-web/src/components/SidePanel.tsx`
- Modify: `packages/editor-web/src/components/LeftToolbar.tsx`
- Modify: `packages/editor-web/src/App.css`

- [ ] **Step 1: Remove the layer switcher from LeftToolbar**

In `LeftToolbar.tsx`: delete the `LAYERS` const, the `layer-switcher` div with its following `tool-divider`, the `activeTileLayer`/`setActiveTileLayer` selectors, and the now-unused `TileLayer` import. Keep everything else.

- [ ] **Step 2: Create LayersPanel.tsx**

Create `packages/editor-web/src/components/LayersPanel.tsx`:

```tsx
import { useState } from 'react';
import { useEditorStore, layerVis } from '../stores/editor.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { api } from '../api/client.js';
import type { Layer } from '@playglim/shared';

export function LayersPanel() {
  const level = useLevelStore((s) => s.currentLevel);
  const addLayer = useLevelStore((s) => s.addLayer);
  const renameLayer = useLevelStore((s) => s.renameLayer);
  const updateLayerProps = useLevelStore((s) => s.updateLayerProps);
  const reorderLayers = useLevelStore((s) => s.reorderLayers);
  const deleteLayer = useLevelStore((s) => s.deleteLayer);

  const activeLayerId = useEditorStore((s) => s.activeLayerId);
  const setActiveLayerId = useEditorStore((s) => s.setActiveLayerId);
  const visibility = useEditorStore((s) => s.layerVisibility);
  const toggleGroup = useEditorStore((s) => s.toggleLayerGroupVisible);
  const toggleChannel = useEditorStore((s) => s.toggleLayerChannelVisible);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);

  if (!level?.layers) return null;

  // Top of the list = closest to camera = highest order.
  const sorted: Layer[] = [...level.layers].sort((a, b) => b.order - a.order);
  const selected: Layer | undefined = level.layers.find((l: Layer) => l.id === activeLayerId);

  const commitRename = async () => {
    if (editingId && editName.trim()) await renameLayer(editingId, editName.trim());
    setEditingId(null);
  };

  const handleAdd = async () => {
    const layer = await addLayer(`Layer ${level.layers.length + 1}`);
    if (layer) setActiveLayerId(layer.id);
  };

  const handleDelete = async () => {
    if (!selected) return;
    if (selected.id === level.spawnLayerId) return;
    const [tiles, collisions] = await Promise.all([
      api.listTiles(level.id), api.listCollisions(level.id),
    ]);
    const tileCount = tiles.filter((t) => t.layerId === selected.id).length;
    const colCount = collisions.filter((c) => c.layerId === selected.id).length;
    const ok = window.confirm(
      `Delete layer "${selected.name}"? This removes ${tileCount} tiles and ${colCount} collision shapes.`,
    );
    if (!ok) return;
    await deleteLayer(selected.id);
    setActiveLayerId(level.spawnLayerId ?? null);
  };

  const handleDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const topFirst = sorted.map((l) => l.id);
    const from = topFirst.indexOf(dragId);
    const to = topFirst.indexOf(targetId);
    topFirst.splice(from, 1);
    topFirst.splice(to, 0, dragId);
    // API expects bottom-to-top (order = index), so reverse the displayed order.
    void reorderLayers([...topFirst].reverse());
    setDragId(null);
  };

  return (
    <div className="layers-panel">
      <div className="layers-header">
        <label className="prompt-label">Layers</label>
        <button className="layers-add-btn" onClick={handleAdd} title="Add layer">+ Add</button>
      </div>
      <ul className="layers-list" role="listbox" aria-label="Layers">
        {sorted.map((layer) => {
          const vis = layerVis(visibility, layer.id);
          const isActive = layer.id === activeLayerId;
          const isSpawn = layer.id === level.spawnLayerId;
          const isExpanded = expanded[layer.id] ?? false;
          return (
            <li key={layer.id}
              className={`layer-row ${isActive ? 'active' : ''} ${vis.group ? '' : 'is-hidden'}`}
              draggable
              onDragStart={() => setDragId(layer.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(layer.id)}
              onClick={() => setActiveLayerId(layer.id)}
              role="option" aria-selected={isActive}>
              <div className="layer-row-main">
                <button className="layer-expand" aria-label={isExpanded ? 'Collapse channels' : 'Expand channels'}
                  aria-expanded={isExpanded}
                  onClick={(e) => { e.stopPropagation(); setExpanded((m) => ({ ...m, [layer.id]: !isExpanded })); }}>
                  {isExpanded ? 'v' : '>'}
                </button>
                {editingId === layer.id ? (
                  <input className="layer-name-input" autoFocus value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => { if (e.key === 'Enter') void commitRename(); if (e.key === 'Escape') setEditingId(null); }}
                    onClick={(e) => e.stopPropagation()} />
                ) : (
                  <span className="layer-name"
                    onDoubleClick={(e) => { e.stopPropagation(); setEditingId(layer.id); setEditName(layer.name); }}>
                    {layer.name}
                  </span>
                )}
                {isSpawn && <span className="layer-spawn-marker" title="Spawn layer">S</span>}
                <button className={`layer-eye ${vis.group ? 'on' : 'off'}`}
                  aria-label={vis.group ? 'Hide layer' : 'Show layer'} aria-pressed={vis.group}
                  onClick={(e) => { e.stopPropagation(); toggleGroup(layer.id); }}>
                  {vis.group ? 'On' : 'Off'}
                </button>
              </div>
              {isExpanded && (
                <div className="layer-channels">
                  {(['tiles', 'collision'] as const).map((channel) => (
                    <div key={channel} className="layer-channel">
                      <span className="layer-channel-name">{channel === 'tiles' ? 'Tiles' : 'Collision'}</span>
                      <button className={`layer-eye ${vis[channel] ? 'on' : 'off'}`}
                        aria-label={`${vis[channel] ? 'Hide' : 'Show'} ${channel}`} aria-pressed={vis[channel]}
                        onClick={(e) => { e.stopPropagation(); toggleChannel(layer.id, channel); }}>
                        {vis[channel] ? 'On' : 'Off'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {selected && (
        <div className="layer-props">
          <div className="layer-prop">
            <label htmlFor="layer-opacity">Opacity</label>
            <input id="layer-opacity" type="range" min={0} max={1} step={0.05}
              value={selected.opacity}
              onChange={(e) => void updateLayerProps(selected.id, { opacity: Number(e.target.value) })} />
            <span className="layer-prop-value">{Math.round(selected.opacity * 100)}%</span>
          </div>
          <div className="layer-prop">
            <label htmlFor="layer-parallax">Parallax</label>
            <input id="layer-parallax" type="range" min={0} max={2} step={0.05}
              value={selected.parallax}
              onChange={(e) => void updateLayerProps(selected.id, { parallax: Number(e.target.value) })} />
            <span className="layer-prop-value">{selected.parallax.toFixed(2)}</span>
          </div>
          <button className="layer-delete-btn" onClick={() => void handleDelete()}
            disabled={selected.id === level.spawnLayerId || level.layers.length <= 1}
            title={selected.id === level.spawnLayerId ? 'Move the spawn point first' : 'Delete layer'}>
            Delete layer
          </button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Swap it into SidePanel**

In `SidePanel.tsx`: replace the `LayerPanel` import/usage with `LayersPanel` (`import { LayersPanel } from './LayersPanel.js';`, `<LayersPanel />`). Delete `packages/editor-web/src/components/LayerPanel.tsx`.

- [ ] **Step 4: CSS**

In `App.css`:
1. Delete the `.layer-switcher`, `.collapsed .layer-switcher`, `.layer-btn`, `.collapsed .layer-btn`, `.layer-btn:hover`, `.layer-btn.active` rules (lines around 253-278) and the comment above them.
2. Find the existing `.layer-panel` / `.layer-list` / `.layer-item` styles (grep `layer-panel`) and delete them.
3. Add, using existing tokens:

```css
/* Layers panel (side panel) */
.layers-panel { display: flex; flex-direction: column; gap: var(--space-sm); }
.layers-header { display: flex; align-items: center; justify-content: space-between; }
.layers-add-btn {
  background: transparent; border: 1px solid var(--slate-border); color: var(--text-secondary);
  border-radius: var(--radius-sm); padding: 2px 8px; font-size: 11px; cursor: pointer;
}
.layers-add-btn:hover { color: var(--text-primary); border-color: var(--text-muted); }
.layers-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.layer-row {
  background: var(--slate-canvas); border: 1px solid transparent; border-radius: var(--radius-sm);
  padding: var(--space-xs) var(--space-sm); cursor: pointer;
}
.layer-row.active { border-color: var(--workshop-blue); }
.layer-row.is-hidden .layer-name { opacity: 0.45; }
.layer-row-main { display: flex; align-items: center; gap: var(--space-sm); }
.layer-expand {
  background: transparent; border: none; color: var(--text-muted); cursor: pointer;
  width: 16px; padding: 0; font-size: 10px;
}
.layer-name { flex: 1; font-size: 12px; color: var(--text-primary); user-select: none; }
.layer-name-input {
  flex: 1; font-size: 12px; background: var(--slate-surface); color: var(--text-primary);
  border: 1px solid var(--workshop-blue); border-radius: var(--radius-xs); padding: 1px 4px; min-width: 0;
}
.layer-spawn-marker {
  color: var(--workshop-blue); font-size: 10px; font-weight: 700;
  border: 1px solid var(--workshop-blue); border-radius: var(--radius-xs); padding: 0 4px;
}
.layer-eye {
  background: transparent; border: none; cursor: pointer; font-size: 10px;
  color: var(--text-secondary); width: 28px; text-align: right;
}
.layer-eye.off { color: var(--text-muted); }
.layer-channels { display: flex; flex-direction: column; gap: 2px; padding: var(--space-xs) 0 0 22px; }
.layer-channel { display: flex; align-items: center; justify-content: space-between; }
.layer-channel-name { font-size: 11px; color: var(--text-secondary); }
.layer-props {
  display: flex; flex-direction: column; gap: var(--space-sm);
  padding-top: var(--space-sm); border-top: 1px solid var(--slate-border);
}
.layer-prop { display: flex; align-items: center; gap: var(--space-sm); }
.layer-prop label { font-size: 11px; color: var(--text-secondary); width: 56px; }
.layer-prop input[type='range'] { flex: 1; }
.layer-prop-value { font-size: 11px; color: var(--text-muted); min-width: 36px; text-align: right; }
.layer-delete-btn {
  background: transparent; border: 1px solid var(--slate-border); color: var(--text-secondary);
  border-radius: var(--radius-sm); padding: 4px 8px; font-size: 11px; cursor: pointer;
}
.layer-delete-btn:hover:not(:disabled) { color: #dc2626; border-color: #dc2626; }
.layer-delete-btn:disabled { opacity: 0.4; cursor: default; }
```

If the grep in (2) shows other class names in use, adapt deletions to what actually exists.

- [ ] **Step 5: Verify it compiles**

```bash
pnpm --filter @playglim/editor-web exec tsc -b
```
Expected: remaining errors only in `App.tsx` / editor classes (Task 7). No errors in components.

- [ ] **Step 6: Commit**

```bash
git add packages/editor-web/src/components packages/editor-web/src/App.css
git commit -m "feat(editor-web): layers panel replaces layer switcher and visibility panel"
```

---

### Task 7: editor-web — per-layer rendering and wiring

**Files:**
- Modify: `packages/editor-web/src/editor/EditorApp.ts`
- Modify: `packages/editor-web/src/editor/TileLayer.ts`
- Modify: `packages/editor-web/src/editor/CollisionLayer.ts`
- Modify: `packages/editor-web/src/editor/tools/PlaceSpawnTool.ts`
- Modify: `packages/editor-web/src/App.tsx`

- [ ] **Step 1: Route tile sprites into per-layer containers**

`TileLayer.ts`: the constructor takes a container resolver instead of a single container:

```ts
constructor(private readonly getLayerContainer: (layerId: string) => Container) {}
```

- Remove the `container` field. Everywhere a sprite/placeholder is added or removed, resolve the container first: `const container = this.getLayerContainer(tile.data?.layerId ?? tile.layerId)`. Store the container on the entry so removal does not depend on resolution: `interface TileEntry { sprite: Sprite; data: Tile; container: Container }` (and a `Map<string, Graphics>` for placeholders with their containers, or store the placeholder's container the same way).
- `clear()` destroys all sprites and clears the map (containers themselves are managed by EditorApp).

`CollisionLayer.ts`: same pattern — `constructor(private readonly getLayerContainer: (layerId: string) => Container)`; `addShape` resolves `this.getLayerContainer(shape.data.layerId)` (the `CollisionShape` type now has `layerId`), entries remember their container for removal. All hit-test logic is unchanged (it iterates `this.shapes`, not containers).

- [ ] **Step 2: EditorApp manages per-layer containers**

In `EditorApp.ts`:

1. Replace the `tileLayer` / `collisionLayer` containers with two roots plus per-layer maps:

```ts
readonly tilesRoot: Container;      // zIndex 0, sortableChildren = true
readonly collisionRoot: Container;  // zIndex 1, sortableChildren = true
readonly uiLayer: Container;        // zIndex 2 (unchanged)
private layerTileContainers = new Map<string, Container>();
private layerCollisionContainers = new Map<string, Container>();
```

Constructor creates the roots (set `sortableChildren = true` on both); `init` adds `tilesRoot`, `collisionRoot`, `uiLayer` to the viewport in that order.

2. Container resolvers (used by the managers; create on demand so out-of-order data never crashes):

```ts
private getTileContainer = (layerId: string): Container => {
  let c = this.layerTileContainers.get(layerId);
  if (!c) { c = new Container(); this.layerTileContainers.set(layerId, c); this.tilesRoot.addChild(c); }
  return c;
};
private getCollisionContainer = (layerId: string): Container => {
  let c = this.layerCollisionContainers.get(layerId);
  if (!c) { c = new Container(); this.layerCollisionContainers.set(layerId, c); this.collisionRoot.addChild(c); }
  return c;
};
```

3. `initLayers` constructs the managers with the resolvers: `new TileLayer(this.getTileContainer)`, `new CollisionLayer(this.getCollisionContainer)`.

4. New public sync method called from React whenever layers or visibility change:

```ts
syncLayers(
  layers: Array<{ id: string; order: number; opacity: number }>,
  visibility: Record<string, { group: boolean; tiles: boolean; collision: boolean }>,
  vis: (map: typeof visibility, id: string) => { group: boolean; tiles: boolean; collision: boolean },
): void {
  const liveIds = new Set(layers.map((l) => l.id));
  for (const [id, c] of this.layerTileContainers) {
    if (!liveIds.has(id)) { c.destroy({ children: true }); this.layerTileContainers.delete(id); }
  }
  for (const [id, c] of this.layerCollisionContainers) {
    if (!liveIds.has(id)) { c.destroy({ children: true }); this.layerCollisionContainers.delete(id); }
  }
  for (const layer of layers) {
    const v = vis(visibility, layer.id);
    const tc = this.getTileContainer(layer.id);
    tc.zIndex = layer.order;
    tc.alpha = layer.opacity;
    tc.visible = v.group && v.tiles;
    const cc = this.getCollisionContainer(layer.id);
    cc.zIndex = layer.order;
    cc.visible = v.group && v.collision;
  }
}
```

5. `setCurrentLevel` additionally calls `this.collisionLayerManager.clear()` and destroys all per-layer containers (clean slate per level).

- [ ] **Step 3: PlaceSpawnTool sets the spawn layer**

In `PlaceSpawnTool.ts`, the update call becomes:

```ts
const activeLayerId = useEditorStore.getState().activeLayerId;
const updated = await api.updateLevel(level.id, {
  spawnX: e.worldX,
  spawnY: e.worldY,
  ...(activeLayerId ? { spawnLayerId: activeLayerId } : {}),
});
```
Add `import { useEditorStore } from '../../stores/editor.store.js';`.

- [ ] **Step 4: Wire App.tsx**

In `App.tsx`:

1. The collision-create callback passes the active layer:
```ts
async (type, vertices) => {
  const level = useLevelStore.getState().currentLevel;
  const layerId = useEditorStore.getState().activeLayerId;
  if (!level || !layerId) return;
  const shape = await api.createCollision(level.id, { type, vertices, layerId });
  editor.collisionLayerManager.addShape(shape);
},
```

2. Replace the `layerVisibility` branch of the store subscription with a layers sync. Import `layerVis` from the editor store and add a subscription to both stores:
```ts
const syncLayers = () => {
  const level = useLevelStore.getState().currentLevel;
  if (!level?.layers) return;
  editor.syncLayers(level.layers, useEditorStore.getState().layerVisibility, layerVis);
};
unsubTool = useEditorStore.subscribe((state, prevState) => {
  if (state.activeTool !== prevState.activeTool) editor.setActiveTool(state.activeTool);
  if (state.layerVisibility !== prevState.layerVisibility) syncLayers();
});
const unsubLevel = useLevelStore.subscribe((state, prevState) => {
  if (state.currentLevel !== prevState.currentLevel) syncLayers();
});
```
Clean up `unsubLevel` in the effect teardown alongside `unsubTool`.

3. In the level-change effect, after `editor.setCurrentLevel(...)`: set the active layer and render the spawn marker:
```ts
if (currentLevel) {
  const { activeLayerId, setActiveLayerId } = useEditorStore.getState();
  const ids = (currentLevel.layers ?? []).map((l: any) => l.id);
  if (!activeLayerId || !ids.includes(activeLayerId)) {
    setActiveLayerId(currentLevel.spawnLayerId ?? ids[0] ?? null);
  }
  api.listCollisions(currentLevel.id).then((shapes) => {
    editor.collisionLayerManager.loadShapes(shapes);
  });
}
```

- [ ] **Step 5: Full editor typecheck and build**

```bash
pnpm --filter @playglim/editor-web exec tsc -b && pnpm --filter @playglim/editor-web build
```
Expected: clean build. Fix any leftover references to `activeTileLayer`, `TileLayer` (the shared type), or `layerVisibility.tiles` style access (grep for them — there must be zero hits in editor-web).

- [ ] **Step 6: Commit**

```bash
git add packages/editor-web/src
git commit -m "feat(editor-web): per-layer rendering, spawn layer, collision layer wiring"
```

---

### Task 8: player-web — layered rendering and spawn-layer physics

**Files:**
- Modify: `packages/player-web/src/scenes/game-scene.ts`

- [ ] **Step 1: Render one container per layer**

In `game-scene.ts` `create()`, replace the three container fields and the tile loop:

Remove fields `bgLayer`, `gameLayer`, `fgLayer`. Add:
```ts
private layerContainers = new Map<string, Phaser.GameObjects.Container>();
```

In `create()`:
```ts
const sortedLayers = [...this.level.layers].sort((a, b) => a.order - b.order);
for (const layer of sortedLayers) {
  const container = this.add.container(0, 0);
  container.setDepth(layer.order * 10);
  container.setAlpha(layer.opacity);
  container.setScrollFactor(layer.parallax);
  this.layerContainers.set(layer.id, container);
}

for (const tile of this.level.tiles) {
  const img = this.add.image(
    tile.x + tile.width / 2,
    tile.y + tile.height / 2,
    `tile-${tile.id}`,
  ).setDisplaySize(tile.width, tile.height);
  this.layerContainers.get(tile.layerId)?.add(img);
}
```

- [ ] **Step 2: Physics only from the spawn layer**

Replace the collision loop source:
```ts
const activeShapes = this.level.collisionShapes.filter(
  (cs) => cs.layerId === this.level.spawnLayerId,
);
for (const cs of activeShapes) { /* existing body-building code unchanged */ }
```

- [ ] **Step 3: Character and ghosts render at the spawn layer's depth**

After creating the character:
```ts
const spawnLayer = this.level.layers.find((l) => l.id === this.level.spawnLayerId);
const characterDepth = (spawnLayer ? spawnLayer.order : 0) * 10 + 5;
this.character.body.setDepth(characterDepth);
```
In `spawnGhost`, after creating `rect` and `label`: `rect.setDepth(characterDepth); label.setDepth(characterDepth);` — store `characterDepth` as a private field `private characterDepth = 5;` set in `create()`.

- [ ] **Step 4: Update the LevelWithRelations type**

In `packages/player-web/src/api.ts` (where `LevelWithRelations` is defined), the level type gains `layers: Layer[]` and `spawnLayerId: string | null`; tiles use `layerId`. Import types from `@playglim/shared` if that is the existing pattern; otherwise extend the local type definition to match.

- [ ] **Step 5: Build**

```bash
pnpm --filter @playglim/player-web build
```
Expected: clean build, zero references to `BACKGROUND`/`FOREGROUND` left in player-web (`grep -rn "BACKGROUND\|FOREGROUND" packages/player-web/src` returns nothing).

- [ ] **Step 6: Commit**

```bash
git add packages/player-web/src
git commit -m "feat(player-web): per-layer containers, opacity, parallax, spawn-layer physics"
```

---

### Task 9: Docs, repo-wide verification

**Files:**
- Modify: `docs/data-model.md`

- [ ] **Step 1: Update data-model.md**

Replace the `layer` bullet (`one of BACKGROUND, GAME, FOREGROUND`) and the JSON example's `"layer": "GAME"` with the new model: document the `Layer` entity (name, order, opacity, parallax), `Tile.layerId`, `CollisionShape.layerId`, `Level.spawnLayerId`, and level file v2 (layers array, spawn.layerId). Keep the doc lean.

- [ ] **Step 2: Repo-wide enum sweep**

```bash
grep -rn "TileLayer\|'BACKGROUND'\|'FOREGROUND'\|activeTileLayer" packages --include="*.ts" --include="*.tsx" | grep -v node_modules | grep -v generated | grep -v dist
```
Expected: zero hits. Fix any stragglers.

- [ ] **Step 3: Full test and build pass**

```bash
pnpm --filter @playglim/shared test && pnpm --filter @playglim/server test && pnpm --filter @playglim/editor-web test && pnpm build
```
Expected: all PASS, build clean.

- [ ] **Step 4: E2E happy path**

The root Playwright test drives editor + player against the dev stack. If the stack is running (`docker compose up -d`), run:
```bash
pnpm test:e2e
```
Expected: PASS (`tests/e2e/happy-path.spec.ts` creates a level, places EXIT collision, plays it). If it fails on layer-related payloads, the most likely cause is a missed `layerId` in a request — fix forward.

- [ ] **Step 5: Commit**

```bash
git add docs/data-model.md
git commit -m "docs: data model reflects user-defined layers"
```
