# Glim Bundle Format and Import/Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Implement the `.glim` bundle format (a ZIP file containing `level.json` plus `assets/` images), provide isomorphic converters between the DB model and the file shape in `@playglim/shared`, and add two server endpoints — one for exporting an existing level as a `.glim` download, one for importing a `.glim` from an HTTPS URL into the local instance.

**Architecture:** Bundle is a standard ZIP. JSON shape is versioned (`"version": 1`) and validated with Zod for runtime safety. Converters in `@playglim/shared` translate between `Level + Tile[] + CollisionShape[]` (Prisma shape) and the canonical `LevelFile` (file shape with relative `imageRef` paths). Server uses `jszip` for in-memory ZIP read/write — bundles are bounded to 50 MB so streaming is unnecessary.

**Tech Stack:** TypeScript 5.7, Fastify 5, Prisma 6, MinIO 8, Zod (new), jszip (new), Vitest 3.

**Source spec:** `docs/superpowers/specs/2026-04-26-glim-oss-relaunch-design.md` (sections "Bundle format (.glim)", "Type sharing", "Import endpoint").

---

## Pre-flight notes

- Plan #2 already added Level metadata (authorName, spawn, publishedAt, updatedAt), TileLayer, and EXIT collision type. The converters use those new fields.
- The user works directly on `main`. No worktree.
- The Glim docker stack must be running (`docker compose up -d postgres minio`).

---

## Task 1: Pre-flight verification

**Files:** No file changes.

- [ ] **Step 1: Verify clean working tree**

```bash
git status --short
```

Expected: empty.

- [ ] **Step 2: Confirm docker stack is up and healthy**

```bash
docker compose ps
```

Expected: `glim-postgres-1` and `glim-minio-1` both `(healthy)`. If not, run `docker compose up -d postgres minio` and wait.

- [ ] **Step 3: Establish baseline**

```bash
pnpm build
pnpm test
```

Expected: 6 packages build, 49 tests pass. Note baseline commit:

```bash
git log -1 --oneline
```

---

## Task 2: Define `LevelFile` type and Zod schema in `@playglim/shared`

**Files:**
- Create: `packages/shared/src/types/level-file.ts`
- Modify: `packages/shared/src/index.ts`
- Modify: `packages/shared/package.json` (add Zod dependency)

The `LevelFile` is the canonical on-disk representation: a JSON shape with relative asset paths. It is intentionally distinct from `Level` (the DB shape with MinIO storage keys).

- [ ] **Step 1: Add Zod to shared dependencies**

```bash
pnpm --filter @playglim/shared add zod
```

Verify it appears in `packages/shared/package.json` `dependencies`.

- [ ] **Step 2: Create `packages/shared/src/types/level-file.ts`**

Use a heredoc to write this file (avoid Write tool's content-tag pitfalls):

```bash
cat > packages/shared/src/types/level-file.ts <<'TS_EOF'
import { z } from 'zod';

export const LEVEL_FILE_VERSION = 1 as const;

const tileFileSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  layer: z.enum(['BACKGROUND', 'GAME', 'FOREGROUND']),
  imageRef: z.string().min(1),
  prompt: z.string(),
  zIndex: z.number().int(),
});

const collisionShapeFileSchema = z.object({
  type: z.enum(['WALL', 'HAZARD', 'WATER', 'EXIT']),
  vertices: z.array(z.tuple([z.number(), z.number()])).min(3),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const levelFileSchema = z.object({
  version: z.literal(LEVEL_FILE_VERSION),
  name: z.string().min(1),
  author: z.string(),
  stylePrompt: z.string(),
  themePrompt: z.string(),
  spawn: z.object({ x: z.number(), y: z.number() }),
  tiles: z.array(tileFileSchema),
  collisionShapes: z.array(collisionShapeFileSchema),
});

export type LevelFile = z.infer<typeof levelFileSchema>;
export type TileFile = z.infer<typeof tileFileSchema>;
export type CollisionShapeFile = z.infer<typeof collisionShapeFileSchema>;
TS_EOF
```

- [ ] **Step 3: Re-export from `packages/shared/src/index.ts`**

Add these lines (preserving existing exports):

```ts
export type { LevelFile, TileFile, CollisionShapeFile } from './types/level-file.js';
export { levelFileSchema, LEVEL_FILE_VERSION } from './types/level-file.js';
```

- [ ] **Step 4: Build shared and verify it compiles**

```bash
pnpm --filter @playglim/shared build
```

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/
git commit -m "feat(shared): add LevelFile type and Zod schema for .glim bundle format"
```

ONE commit only.

---

## Task 3: Implement `levelToFile` and `fileToLevel` converters

**Files:**
- Create: `packages/shared/src/converters/level-converter.ts`
- Create: `packages/shared/src/converters/level-converter.test.ts`
- Modify: `packages/shared/src/index.ts`

Converters translate between DB shape (`Level + Tile[] + CollisionShape[]` with MinIO `imageKey`) and file shape (`LevelFile` with relative `imageRef`).

- [ ] **Step 1: Create the converter module**

```bash
mkdir -p packages/shared/src/converters
cat > packages/shared/src/converters/level-converter.ts <<'TS_EOF'
import { LEVEL_FILE_VERSION, type LevelFile } from '../types/level-file.js';
import type { Level } from '../types/level.js';
import type { Tile } from '../types/tile.js';
import type { CollisionShape } from '../types/collision-shape.js';

interface LevelWithRelations {
  level: Level;
  tiles: Tile[];
  collisionShapes: CollisionShape[];
}

/**
 * Build a LevelFile from a Level + its tiles + its collisions.
 * `assetExtension` controls the file extension used for relative imageRef paths
 * (default 'webp'). Tiles are renumbered so imageRef is deterministic
 * (assets/tile-001.webp, tile-002.webp, ...) regardless of original imageKey.
 *
 * Returns the LevelFile plus a mapping from imageRef back to imageKey so the
 * caller can fetch the actual bytes from storage and place them under the
 * matching path in the bundle.
 */
export function levelToFile(
  data: LevelWithRelations,
  assetExtension = 'webp',
): { file: LevelFile; assetMap: Map<string, string> } {
  const assetMap = new Map<string, string>();
  const tiles = data.tiles.map((tile, index) => {
    const ref = `assets/tile-${String(index + 1).padStart(3, '0')}.${assetExtension}`;
    assetMap.set(ref, tile.imageKey);
    return {
      x: tile.x,
      y: tile.y,
      width: tile.width,
      height: tile.height,
      layer: tile.layer,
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
    spawn: { x: data.level.spawnX, y: data.level.spawnY },
    tiles,
    collisionShapes: data.collisionShapes.map((cs) => ({
      type: cs.type,
      vertices: cs.vertices as [number, number][],
      metadata: cs.metadata as Record<string, unknown>,
    })),
  };

  return { file, assetMap };
}

/**
 * Convert a LevelFile to the inputs the caller can hand to Prisma.
 * Returns Level fields, Tile inputs (with placeholder imageKey — the caller
 * uploads each asset and replaces imageKey before persisting), and
 * CollisionShape inputs.
 *
 * `imageKeyResolver` is an optional callback: given the imageRef from the
 * file, it returns the storage key to use. If omitted, imageRef is used
 * verbatim as imageKey (useful for unit tests; production should always
 * resolve via storage upload).
 */
export interface LevelInputs {
  level: {
    name: string;
    authorName: string;
    stylePrompt: string;
    themePrompt: string;
    spawnX: number;
    spawnY: number;
  };
  tiles: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    imageKey: string;
    prompt: string;
    layer: 'BACKGROUND' | 'GAME' | 'FOREGROUND';
    zIndex: number;
  }>;
  collisionShapes: Array<{
    type: 'WALL' | 'HAZARD' | 'WATER' | 'EXIT';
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
    },
    tiles: file.tiles.map((t) => ({
      x: t.x,
      y: t.y,
      width: t.width,
      height: t.height,
      imageKey: imageKeyResolver(t.imageRef),
      prompt: t.prompt,
      layer: t.layer,
      zIndex: t.zIndex,
    })),
    collisionShapes: file.collisionShapes.map((cs) => ({
      type: cs.type,
      vertices: cs.vertices,
      metadata: cs.metadata ?? {},
    })),
  };
}
TS_EOF
```

- [ ] **Step 2: Create unit tests for the converters**

```bash
cat > packages/shared/src/converters/level-converter.test.ts <<'TS_EOF'
import { describe, it, expect } from 'vitest';
import { levelToFile, fileToLevel } from './level-converter.js';
import { LEVEL_FILE_VERSION } from '../types/level-file.js';

const makeLevel = () => ({
  level: {
    id: 'l1',
    name: 'First Embers',
    authorName: 'alice',
    stylePrompt: 'neon synthwave',
    themePrompt: 'abandoned city',
    spawnX: 100,
    spawnY: 500,
    publishedAt: null,
    createdAt: new Date('2026-04-01'),
    updatedAt: new Date('2026-04-02'),
  },
  tiles: [
    {
      id: 't1', levelId: 'l1', x: 0, y: 0, width: 512, height: 512,
      imageKey: 'minio-key-abc', prompt: 'first tile', layer: 'GAME' as const, zIndex: 0,
      createdAt: new Date('2026-04-01'),
    },
    {
      id: 't2', levelId: 'l1', x: 512, y: 0, width: 512, height: 512,
      imageKey: 'minio-key-def', prompt: 'second tile', layer: 'BACKGROUND' as const, zIndex: 1,
      createdAt: new Date('2026-04-01'),
    },
  ],
  collisionShapes: [
    { id: 'c1', levelId: 'l1', type: 'WALL' as const,
      vertices: [[0, 0], [100, 0], [100, 100]] as [number, number][],
      metadata: {} },
    { id: 'c2', levelId: 'l1', type: 'EXIT' as const,
      vertices: [[200, 200], [300, 200], [300, 300]] as [number, number][],
      metadata: { winsLevel: true } },
  ],
});

describe('levelToFile', () => {
  it('produces a versioned file with deterministic asset refs', () => {
    const { file, assetMap } = levelToFile(makeLevel());
    expect(file.version).toBe(LEVEL_FILE_VERSION);
    expect(file.name).toBe('First Embers');
    expect(file.author).toBe('alice');
    expect(file.spawn).toEqual({ x: 100, y: 500 });
    expect(file.tiles).toHaveLength(2);
    expect(file.tiles[0].imageRef).toBe('assets/tile-001.webp');
    expect(file.tiles[1].imageRef).toBe('assets/tile-002.webp');
    expect(file.collisionShapes).toHaveLength(2);
    expect(file.collisionShapes[1].type).toBe('EXIT');
    expect(assetMap.get('assets/tile-001.webp')).toBe('minio-key-abc');
    expect(assetMap.get('assets/tile-002.webp')).toBe('minio-key-def');
  });

  it('respects custom asset extension', () => {
    const { file } = levelToFile(makeLevel(), 'png');
    expect(file.tiles[0].imageRef).toBe('assets/tile-001.png');
  });
});

describe('fileToLevel', () => {
  it('round-trips through file format with a resolver', () => {
    const { file, assetMap } = levelToFile(makeLevel());
    const resolved = fileToLevel(file, (ref) => `new-key-${assetMap.get(ref)}`);

    expect(resolved.level.name).toBe('First Embers');
    expect(resolved.level.authorName).toBe('alice');
    expect(resolved.level.spawnX).toBe(100);
    expect(resolved.level.spawnY).toBe(500);
    expect(resolved.tiles).toHaveLength(2);
    expect(resolved.tiles[0].imageKey).toBe('new-key-minio-key-abc');
    expect(resolved.tiles[0].layer).toBe('GAME');
    expect(resolved.collisionShapes).toHaveLength(2);
    expect(resolved.collisionShapes[1].type).toBe('EXIT');
    expect(resolved.collisionShapes[1].metadata).toEqual({ winsLevel: true });
  });

  it('uses imageRef as imageKey when no resolver is given', () => {
    const { file } = levelToFile(makeLevel());
    const resolved = fileToLevel(file);
    expect(resolved.tiles[0].imageKey).toBe('assets/tile-001.webp');
  });
});
TS_EOF
```

- [ ] **Step 3: Re-export converters from `packages/shared/src/index.ts`**

Add to the shared index:

```ts
export { levelToFile, fileToLevel } from './converters/level-converter.js';
export type { LevelInputs } from './converters/level-converter.js';
```

- [ ] **Step 4: Add Vitest config to shared and a test script**

The shared package currently has no test runner. Add:

In `packages/shared/package.json`, add to `scripts`:

```json
"test": "vitest run"
```

Add `vitest` to `devDependencies`:

```bash
pnpm --filter @playglim/shared add -D vitest
```

- [ ] **Step 5: Run shared tests**

```bash
pnpm --filter @playglim/shared test
```

Expected: 4 tests pass (2 in `levelToFile`, 2 in `fileToLevel`).

- [ ] **Step 6: Run the whole workspace tests**

```bash
pnpm test
```

Expected: server tests still 49/49; shared tests 4/4. Total 53.

- [ ] **Step 7: Commit**

```bash
git add packages/shared/
git commit -m "feat(shared): add levelToFile and fileToLevel converters with unit tests"
```

ONE commit only.

---

## Task 4: Add ZIP infrastructure and helper module to server

**Files:**
- Modify: `packages/server/package.json` (add jszip + zod)
- Create: `packages/server/src/services/glim-bundle.service.ts`

The bundle service handles ZIP read/write. It depends on `MinioStorageService` (already exists) for fetching/uploading asset bytes.

- [ ] **Step 1: Add jszip and zod to server dependencies**

Zod is already in shared (Task 2). Server needs its own copy because it imports `levelFileSchema` from shared but uses Zod's `parse` at runtime.

```bash
pnpm --filter @playglim/server add jszip zod
pnpm --filter @playglim/server add -D @types/jszip
```

Verify they appear in `packages/server/package.json`.

- [ ] **Step 2: Create the bundle service**

```bash
cat > packages/server/src/services/glim-bundle.service.ts <<'TS_EOF'
import JSZip from 'jszip';
import { levelFileSchema, levelToFile, type LevelFile } from '@playglim/shared';
import type { Level, Tile, CollisionShape } from '@playglim/shared';
import type { StorageService } from './storage.service.js';

const MAX_BUNDLE_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_TILES = 500;

export class GlimBundleService {
  constructor(private readonly storage: StorageService) {}

  /**
   * Build a .glim bundle (zip Buffer) from a Level + its relations.
   * Fetches each tile asset from MinIO and packs it under the
   * deterministic relative path produced by levelToFile.
   */
  async export(args: {
    level: Level;
    tiles: Tile[];
    collisionShapes: CollisionShape[];
  }): Promise<Buffer> {
    const { file, assetMap } = levelToFile({
      level: args.level,
      tiles: args.tiles,
      collisionShapes: args.collisionShapes,
    });

    const zip = new JSZip();
    zip.file('level.json', JSON.stringify(file, null, 2));

    for (const [imageRef, imageKey] of assetMap.entries()) {
      const bytes = await this.storage.getObject(imageKey);
      zip.file(imageRef, bytes);
    }

    return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  }

  /**
   * Parse, validate, and extract a .glim bundle.
   * Returns the parsed LevelFile and a map from imageRef to the asset bytes.
   * Throws BundleValidationError on any structural problem.
   */
  async readAndValidate(bundleBytes: Buffer): Promise<{
    file: LevelFile;
    assets: Map<string, Buffer>;
  }> {
    if (bundleBytes.byteLength > MAX_BUNDLE_BYTES) {
      throw new BundleValidationError(`Bundle exceeds ${MAX_BUNDLE_BYTES} bytes`);
    }

    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(bundleBytes);
    } catch (e) {
      throw new BundleValidationError('Bundle is not a valid ZIP archive');
    }

    const levelJsonEntry = zip.file('level.json');
    if (!levelJsonEntry) {
      throw new BundleValidationError('Bundle is missing level.json at root');
    }

    let file: LevelFile;
    try {
      const json = JSON.parse(await levelJsonEntry.async('string'));
      file = levelFileSchema.parse(json);
    } catch (e) {
      throw new BundleValidationError(`level.json is invalid: ${(e as Error).message}`);
    }

    if (file.tiles.length > MAX_TILES) {
      throw new BundleValidationError(`Bundle has ${file.tiles.length} tiles (max ${MAX_TILES})`);
    }

    const assets = new Map<string, Buffer>();
    for (const tile of file.tiles) {
      const entry = zip.file(tile.imageRef);
      if (!entry) {
        throw new BundleValidationError(`Asset missing from bundle: ${tile.imageRef}`);
      }
      const bytes = await entry.async('nodebuffer');
      assets.set(tile.imageRef, bytes);
    }

    return { file, assets };
  }

  /**
   * Download a .glim bundle from an HTTPS URL with size enforcement.
   */
  async fetchFromUrl(url: string): Promise<Buffer> {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      throw new BundleValidationError('URL must use https://');
    }

    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) {
      throw new BundleValidationError(`HTTP ${res.status} fetching bundle`);
    }

    const reader = res.body?.getReader();
    if (!reader) {
      throw new BundleValidationError('Response has no body');
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BUNDLE_BYTES) {
        throw new BundleValidationError(`Bundle exceeds ${MAX_BUNDLE_BYTES} bytes`);
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  }
}

export class BundleValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BundleValidationError';
  }
}
TS_EOF
```

- [ ] **Step 3: Verify build**

```bash
pnpm --filter @playglim/server build
```

Expected: exit 0.

If it fails on missing `getObject` on `StorageService`, that means the existing storage service uses a different method name. Read `packages/server/src/services/storage.service.ts` and use the actual method name (e.g., it might be `download`, `getStream`, etc.). Adjust the bundle service accordingly. STOP and report if you have to make a non-trivial adaptation.

- [ ] **Step 4: Commit**

```bash
git add packages/server/
git commit -m "feat(server): add GlimBundleService for .glim ZIP read/write/fetch"
```

ONE commit only.

---

## Task 5: Implement `GET /api/levels/:id/export`

**Files:**
- Modify: `packages/server/src/routes/levels.ts`
- Modify: `packages/server/src/server.ts` (wire up GlimBundleService)
- Create: `packages/server/tests/routes/levels-export.test.ts`

- [ ] **Step 1: Read the current `levels.ts` route file**

```bash
cat packages/server/src/routes/levels.ts
```

Note the existing route registration pattern, and confirm there is access to Prisma (`fastify.prisma`) and storage (`fastify.storage`).

- [ ] **Step 2: Wire `GlimBundleService` into the Fastify instance**

In `packages/server/src/server.ts`, after the existing `app.decorate('storage', ...)` call, add:

```ts
import { GlimBundleService } from './services/glim-bundle.service.js';
// ... after storage decoration
const glimBundle = new GlimBundleService(storage);
app.decorate('glimBundle', glimBundle);
```

Also extend the Fastify instance type declaration (likely in `packages/server/src/types.d.ts` or similar) to include `glimBundle: GlimBundleService`. Find the type declaration file:

```bash
grep -rn "storage:" packages/server/src/ | grep "interface\|declare"
```

Add the new decorator type next to the existing storage one.

- [ ] **Step 3: Add the export route**

In `packages/server/src/routes/levels.ts`, register a new GET route:

```ts
// inside levelRoutes(fastify) function body
fastify.get<{ Params: { id: string } }>('/api/levels/:id/export', async (req, reply) => {
  const { id } = req.params;
  const level = await fastify.prisma.level.findUnique({
    where: { id },
    include: { tiles: { orderBy: { zIndex: 'asc' } }, collisionShapes: true },
  });
  if (!level) {
    return reply.code(404).send({ error: 'Level not found' });
  }

  const bundle = await fastify.glimBundle.export({
    level,
    tiles: level.tiles,
    collisionShapes: level.collisionShapes,
  });

  const slug = level.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level';
  reply
    .header('Content-Type', 'application/zip')
    .header('Content-Disposition', `attachment; filename="${slug}.glim"`)
    .send(bundle);
});
```

- [ ] **Step 4: Write integration test**

```bash
cat > packages/server/tests/routes/levels-export.test.ts <<'TS_EOF'
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import JSZip from 'jszip';
import { app, prisma } from '../../src/server.js';

describe('GET /api/levels/:id/export', () => {
  beforeEach(async () => {
    await prisma.tile.deleteMany();
    await prisma.collisionShape.deleteMany();
    await prisma.level.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns a valid .glim zip with level.json and assets', async () => {
    // Seed a level with one tile (need to actually upload an asset to MinIO)
    const level = await prisma.level.create({
      data: {
        name: 'Test Level',
        authorName: 'tester',
        stylePrompt: 'neon',
        themePrompt: 'city',
        spawnX: 50,
        spawnY: 100,
      },
    });

    // Upload a tiny dummy PNG to MinIO under a known key
    const dummyBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); // PNG header
    const imageKey = `test-tile-${level.id}`;
    await app.storage.putObject(imageKey, dummyBytes, 'image/png');

    await prisma.tile.create({
      data: {
        levelId: level.id,
        x: 0, y: 0, width: 512, height: 512,
        imageKey,
        prompt: 'a tile',
        layer: 'GAME',
        zIndex: 0,
      },
    });

    await prisma.collisionShape.create({
      data: {
        levelId: level.id,
        type: 'EXIT',
        vertices: [[0, 0], [10, 0], [10, 10]],
      },
    });

    const res = await app.inject({ method: 'GET', url: `/api/levels/${level.id}/export` });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/zip');
    expect(res.headers['content-disposition']).toContain('test-level.glim');

    const zip = await JSZip.loadAsync(res.rawPayload);
    const json = JSON.parse(await zip.file('level.json')!.async('string'));
    expect(json.version).toBe(1);
    expect(json.name).toBe('Test Level');
    expect(json.author).toBe('tester');
    expect(json.tiles).toHaveLength(1);
    expect(json.tiles[0].imageRef).toBe('assets/tile-001.webp');
    expect(json.collisionShapes[0].type).toBe('EXIT');

    const asset = await zip.file('assets/tile-001.webp')!.async('nodebuffer');
    expect(asset).toEqual(dummyBytes);
  });

  it('returns 404 for an unknown level id', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/levels/no-such-id/export' });
    expect(res.statusCode).toBe(404);
  });
});
TS_EOF
```

Note: this test calls `app.storage.putObject(...)`. Confirm that method exists; otherwise use whichever upload method `StorageService` exposes.

- [ ] **Step 5: Run the new test**

```bash
pnpm --filter @playglim/server test -- levels-export
```

Expected: 2 tests pass.

If a test fails with "method not found" on storage, adapt the test to the actual storage API (don't blindly modify the storage service).

- [ ] **Step 6: Run all tests**

```bash
pnpm test
```

Expected: 49 + 4 + 2 = 55 tests pass.

- [ ] **Step 7: Commit**

```bash
git add packages/server/
git commit -m "feat(server): add GET /api/levels/:id/export endpoint"
```

---

## Task 6: Implement `POST /api/levels/import-url` and round-trip test

**Files:**
- Modify: `packages/server/src/routes/levels.ts`
- Create: `packages/server/tests/routes/levels-import.test.ts`

- [ ] **Step 1: Add the import route**

In `packages/server/src/routes/levels.ts`, register:

```ts
fastify.post<{ Body: { url: string } }>('/api/levels/import-url', async (req, reply) => {
  const { url } = req.body ?? {};
  if (!url || typeof url !== 'string') {
    return reply.code(400).send({ error: 'url is required' });
  }

  let bundle: Buffer;
  try {
    bundle = await fastify.glimBundle.fetchFromUrl(url);
  } catch (e) {
    return reply.code(400).send({ error: (e as Error).message });
  }

  let parsed;
  try {
    parsed = await fastify.glimBundle.readAndValidate(bundle);
  } catch (e) {
    return reply.code(400).send({ error: (e as Error).message });
  }

  // Upload assets to MinIO under fresh keys, build imageRef -> imageKey map.
  const keyMap = new Map<string, string>();
  for (const [imageRef, bytes] of parsed.assets.entries()) {
    const newKey = `imported-${crypto.randomUUID()}-${imageRef.replace(/[^a-z0-9]/gi, '-')}`;
    await fastify.storage.putObject(newKey, bytes, 'image/webp');
    keyMap.set(imageRef, newKey);
  }

  // Translate file -> Prisma inputs using keyMap as the imageKey resolver.
  const { fileToLevel } = await import('@playglim/shared');
  const inputs = fileToLevel(parsed.file, (ref) => keyMap.get(ref) ?? ref);

  const created = await fastify.prisma.level.create({
    data: {
      ...inputs.level,
      tiles: { create: inputs.tiles },
      collisionShapes: { create: inputs.collisionShapes.map((c) => ({
        type: c.type,
        vertices: c.vertices,
        metadata: c.metadata,
      })) },
    },
  });

  return reply.code(201).send({ levelId: created.id });
});
```

(The `crypto.randomUUID()` is a Node 19+ global; no import needed.)

- [ ] **Step 2: Write integration test for import (with round-trip)**

```bash
cat > packages/server/tests/routes/levels-import.test.ts <<'TS_EOF'
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { app, prisma } from '../../src/server.js';

describe('POST /api/levels/import-url', () => {
  beforeEach(async () => {
    await prisma.tile.deleteMany();
    await prisma.collisionShape.deleteMany();
    await prisma.level.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects missing url', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/levels/import-url', payload: {} });
    expect(res.statusCode).toBe(400);
  });

  it('rejects http:// url (https only)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/levels/import-url',
      payload: { url: 'http://example.com/x.glim' },
    });
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).error).toContain('https');
  });

  it('round-trips an exported level', async () => {
    // 1. Create + export a level
    const original = await prisma.level.create({
      data: {
        name: 'Round Trip',
        authorName: 'tester',
        stylePrompt: 's',
        themePrompt: 't',
        spawnX: 1,
        spawnY: 2,
      },
    });
    const dummy = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const key = `roundtrip-${original.id}`;
    await app.storage.putObject(key, dummy, 'image/png');
    await prisma.tile.create({
      data: { levelId: original.id, x: 0, y: 0, width: 100, height: 100,
        imageKey: key, prompt: 'p', layer: 'GAME', zIndex: 0 },
    });
    await prisma.collisionShape.create({
      data: { levelId: original.id, type: 'WALL', vertices: [[0,0],[1,0],[1,1]] },
    });

    const exportRes = await app.inject({
      method: 'GET',
      url: `/api/levels/${original.id}/export`,
    });
    const bundle = exportRes.rawPayload;

    // 2. Replay through the import path with a stubbed fetchFromUrl
    const original_fetch = app.glimBundle.fetchFromUrl.bind(app.glimBundle);
    app.glimBundle.fetchFromUrl = async () => bundle;

    try {
      const importRes = await app.inject({
        method: 'POST',
        url: '/api/levels/import-url',
        payload: { url: 'https://example.com/test.glim' },
      });
      expect(importRes.statusCode).toBe(201);
      const { levelId: importedId } = JSON.parse(importRes.body);

      const imported = await prisma.level.findUnique({
        where: { id: importedId },
        include: { tiles: true, collisionShapes: true },
      });

      expect(imported).not.toBeNull();
      expect(imported!.name).toBe('Round Trip');
      expect(imported!.authorName).toBe('tester');
      expect(imported!.spawnX).toBe(1);
      expect(imported!.tiles).toHaveLength(1);
      expect(imported!.tiles[0].layer).toBe('GAME');
      expect(imported!.collisionShapes).toHaveLength(1);
      expect(imported!.collisionShapes[0].type).toBe('WALL');
    } finally {
      app.glimBundle.fetchFromUrl = original_fetch;
    }
  });
});
TS_EOF
```

- [ ] **Step 3: Run the new tests**

```bash
pnpm --filter @playglim/server test -- levels-import
```

Expected: 3 tests pass.

- [ ] **Step 4: Run the full test suite**

```bash
pnpm test
```

Expected: 49 (existing) + 4 (shared converters) + 2 (export) + 3 (import) = 58 tests pass.

- [ ] **Step 5: Commit**

```bash
git add packages/server/
git commit -m "feat(server): add POST /api/levels/import-url endpoint with round-trip test"
```

---

## Task 7: Final verification

**Files:** none modified.

- [ ] **Step 1: Clean build + full test**

```bash
pnpm build
pnpm test
```

Expected: 6 packages build; ~58 tests pass.

- [ ] **Step 2: Smoke test with curl against the running server**

```bash
SETTINGS_ENCRYPTION_KEY=$(grep SETTINGS_ENCRYPTION_KEY .env | cut -d= -f2) pnpm --filter @playglim/server dev &
SERVER_PID=$!
until curl -s http://localhost:3001/api/health >/dev/null 2>&1; do sleep 1; done

# Create a quick level via the existing POST /api/levels and try to export it.
LEVEL_ID=$(curl -s -X POST http://localhost:3001/api/levels -H "Content-Type: application/json" \
  -d '{"name":"smoke test"}' | grep -o '"id":"[^"]*"' | cut -d'"' -f4)

curl -s -o /tmp/smoke.glim -w "%{http_code}\n" http://localhost:3001/api/levels/${LEVEL_ID}/export

# Verify file is a zip with level.json
unzip -l /tmp/smoke.glim | head -10

kill $SERVER_PID 2>/dev/null
wait 2>/dev/null
rm -f /tmp/smoke.glim
```

Expected: HTTP 200 from export, `unzip -l` shows `level.json` in the archive (and assets/ if there were tiles — none here since smoke test created an empty level).

- [ ] **Step 3: Final commit if any drift was found**

If everything passed, no commit needed.

---

## Done criteria

1. `@playglim/shared` exports `LevelFile`, `levelFileSchema`, `LEVEL_FILE_VERSION`, `levelToFile`, `fileToLevel`.
2. `packages/shared/` has 4 unit tests passing.
3. `packages/server/src/services/glim-bundle.service.ts` exports `GlimBundleService` and `BundleValidationError`.
4. `GET /api/levels/:id/export` returns a valid `.glim` ZIP with `level.json` + `assets/`.
5. `POST /api/levels/import-url` accepts an HTTPS URL, validates the bundle, uploads assets to MinIO, persists the level.
6. Round-trip test (export → import → compare) passes.
7. Total test count is around 58 (was 49) — the exact count depends on whether shared had tests before; verify all green.
8. All commits are on `main`.
