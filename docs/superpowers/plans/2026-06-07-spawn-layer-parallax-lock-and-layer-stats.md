# Spawn Layer Parallax Lock and Layer Stats Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enforce the invariant "spawn layer always has parallax 1" (server + editor UI) and replace the client-side tile/collision counting on layer delete with a server-side stats endpoint.

**Architecture:** Two server-side guards (level PATCH resets the new spawn layer's parallax in a transaction; layer PATCH rejects parallax changes on the spawn layer with 409) plus a new `GET /api/layers/:id/stats` count endpoint. The editor disables the parallax slider on the spawn layer, uses the stats endpoint in the delete confirmation, and refetches the level after placing the spawn so the reset parallax is reflected immediately.

**Tech Stack:** Fastify 5 + Prisma 6 (server), Vitest (server tests via `app.inject`), React 19 + Zustand 5 (editor-web), pnpm workspaces + turbo.

**Spec:** `docs/superpowers/specs/2026-06-07-spawn-layer-parallax-lock-and-layer-stats-design.md`

---

## Important context for every task

- **The working tree has unrelated uncommitted changes** (settings/provider work in `App.tsx`, `Toolbar.tsx`, server AI providers, several test files, `docker-compose.override.yml`). NEVER use `git add -A` or `git add .`. Stage ONLY the files listed in your task's commit step. Do not touch or revert the unrelated changes.
- Work directly on `main`. No feature branches, no worktrees.
- No emoji anywhere, including commit messages.
- Server tests hit the local dev database. If a test fails with a connection error, run `docker compose up -d` from the repo root first, then retry.
- Run only the layers test file, not the whole suite (unrelated WIP may make other suites red): `pnpm --filter @playglim/server exec vitest run tests/routes/layers.test.ts`
- End every commit message with the trailer line:
  `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`

## File structure

| File | Change |
|---|---|
| `packages/server/src/routes/levels.ts` | PATCH `/api/levels/:id`: transaction that also resets the new spawn layer's parallax to 1 |
| `packages/server/src/routes/layers.ts` | PATCH `/api/layers/:id`: 409 guard for spawn-layer parallax; new GET `/api/layers/:id/stats` |
| `packages/server/tests/routes/layers.test.ts` | New tests for all three server behaviors |
| `packages/editor-web/src/api/client.ts` | New `getLayerStats` |
| `packages/editor-web/src/components/LayersPanel.tsx` | Stats-based delete confirmation; disabled parallax slider + hint on spawn layer |
| `packages/editor-web/src/App.css` | `.layer-prop-hint` style |
| `packages/editor-web/src/stores/level.store.ts` | New `refreshCurrentLevel` action |
| `packages/editor-web/src/editor/tools/PlaceSpawnTool.ts` | Refetch level after placing spawn |

---

### Task 1: Server — level PATCH resets spawn layer parallax

**Files:**
- Modify: `packages/server/src/routes/levels.ts:59-80`
- Test: `packages/server/tests/routes/layers.test.ts`

- [ ] **Step 1: Write the failing test**

Append inside the `describe('Layer routes', ...)` block in `packages/server/tests/routes/layers.test.ts`:

```typescript
it('PATCH /api/levels/:id with spawnLayerId resets that layer parallax to 1', async () => {
  const created = await app.inject({
    method: 'POST', url: `/api/levels/${levelId}/layers`, payload: { name: 'New Spawn Home' },
  });
  const newLayerId = created.json().id;
  // Non-spawn layer: parallax change is allowed
  await app.inject({
    method: 'PATCH', url: `/api/layers/${newLayerId}`, payload: { parallax: 0.5 },
  });

  const res = await app.inject({
    method: 'PATCH', url: `/api/levels/${levelId}`,
    payload: { spawnLayerId: newLayerId },
  });
  expect(res.statusCode).toBe(200);
  expect(res.json().spawnLayerId).toBe(newLayerId);

  const layer = await prisma.layer.findUnique({ where: { id: newLayerId } });
  expect(layer?.parallax).toBe(1);

  // Restore the original spawn layer so later tests keep their assumptions
  await app.inject({
    method: 'PATCH', url: `/api/levels/${levelId}`,
    payload: { spawnLayerId: mainLayerId },
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @playglim/server exec vitest run tests/routes/layers.test.ts`
Expected: the new test FAILS on `expect(layer?.parallax).toBe(1)` (got 0.5). All pre-existing tests PASS.

- [ ] **Step 3: Implement the transaction in the level PATCH route**

In `packages/server/src/routes/levels.ts`, replace the body of the `app.patch('/api/levels/:id', ...)` handler (currently lines 59-80):

```typescript
  app.patch('/api/levels/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body as {
      name?: string;
      stylePrompt?: string;
      themePrompt?: string;
      authorName?: string;
      spawnX?: number;
      spawnY?: number;
      spawnLayerId?: string;
      publishedAt?: string | null;
    };
    const level = await prisma.$transaction(async (tx) => {
      const updated = await tx.level.update({
        where: { id },
        data: {
          ...data,
          publishedAt: data.publishedAt === null ? null
            : data.publishedAt ? new Date(data.publishedAt) : undefined,
        },
      });
      // Spawn layer invariant: the spawn layer always renders at parallax 1,
      // otherwise tiles drift away from their collision shapes.
      if (data.spawnLayerId) {
        await tx.layer.update({ where: { id: data.spawnLayerId }, data: { parallax: 1 } });
      }
      return updated;
    });
    return level;
  });
```

Note: `reply` stays unused in this handler, same as before; keep the signature as-is.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @playglim/server exec vitest run tests/routes/layers.test.ts`
Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/routes/levels.ts packages/server/tests/routes/layers.test.ts
git commit -m "feat(server): setting spawnLayerId resets that layer's parallax to 1

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: Server — layer PATCH rejects parallax changes on the spawn layer

**Files:**
- Modify: `packages/server/src/routes/layers.ts:26-42`
- Test: `packages/server/tests/routes/layers.test.ts`

- [ ] **Step 1: Write the failing test**

Append inside the `describe('Layer routes', ...)` block in `packages/server/tests/routes/layers.test.ts`:

```typescript
it('PATCH /api/layers/:id refuses parallax changes on the spawn layer', async () => {
  const res = await app.inject({
    method: 'PATCH', url: `/api/layers/${mainLayerId}`, payload: { parallax: 0.5 },
  });
  expect(res.statusCode).toBe(409);

  const layer = await prisma.layer.findUnique({ where: { id: mainLayerId } });
  expect(layer?.parallax).toBe(1);
});

it('PATCH /api/layers/:id allows parallax: 1 and other props on the spawn layer', async () => {
  const res = await app.inject({
    method: 'PATCH', url: `/api/layers/${mainLayerId}`,
    payload: { parallax: 1, opacity: 0.8 },
  });
  expect(res.statusCode).toBe(200);
  expect(res.json().opacity).toBe(0.8);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @playglim/server exec vitest run tests/routes/layers.test.ts`
Expected: the first new test FAILS (`expected 200 to be 409`). All other tests PASS.

- [ ] **Step 3: Add the guard to the layer PATCH route**

In `packages/server/src/routes/layers.ts`, replace the `app.patch('/api/layers/:id', ...)` handler (currently lines 26-42) with:

```typescript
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
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = request.body as { name?: string; opacity?: number; parallax?: number };
    // Spawn layer invariant: parallax is locked to 1 (tiles would drift away
    // from their collision shapes otherwise).
    if (data.parallax !== undefined && data.parallax !== 1) {
      const layer = await prisma.layer.findUnique({ where: { id }, select: { levelId: true } });
      if (layer) {
        const level = await prisma.level.findUnique({
          where: { id: layer.levelId }, select: { spawnLayerId: true },
        });
        if (level?.spawnLayerId === id) {
          return reply.code(409).send({ error: 'Spawn layer is locked to parallax 1' });
        }
      }
    }
    return prisma.layer.update({ where: { id }, data });
  });
```

(If the layer does not exist, `prisma.layer.update` throws exactly as it did before; no behavior change for unknown ids.)

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @playglim/server exec vitest run tests/routes/layers.test.ts`
Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/routes/layers.ts packages/server/tests/routes/layers.test.ts
git commit -m "feat(server): lock spawn layer parallax to 1 on layer PATCH

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Server — GET /api/layers/:id/stats

**Files:**
- Modify: `packages/server/src/routes/layers.ts` (add route after the PATCH route)
- Test: `packages/server/tests/routes/layers.test.ts`

- [ ] **Step 1: Write the failing test**

Append inside the `describe('Layer routes', ...)` block in `packages/server/tests/routes/layers.test.ts`:

```typescript
it('GET /api/layers/:id/stats counts tiles and collisions of that layer only', async () => {
  const created = await app.inject({
    method: 'POST', url: `/api/levels/${levelId}/layers`, payload: { name: 'Stats' },
  });
  const statsLayerId = created.json().id;

  await prisma.tile.createMany({
    data: [
      { levelId, layerId: statsLayerId, x: 0, y: 0, width: 64, height: 64, imageKey: 'stats-a', prompt: '', zIndex: 0 },
      { levelId, layerId: statsLayerId, x: 64, y: 0, width: 64, height: 64, imageKey: 'stats-b', prompt: '', zIndex: 1 },
      { levelId, layerId: mainLayerId, x: 0, y: 64, width: 64, height: 64, imageKey: 'stats-other', prompt: '', zIndex: 2 },
    ],
  });
  await prisma.collisionShape.create({
    data: { levelId, layerId: statsLayerId, type: 'WALL', vertices: [[0, 0], [64, 0], [64, 64]] },
  });

  const res = await app.inject({ method: 'GET', url: `/api/layers/${statsLayerId}/stats` });
  expect(res.statusCode).toBe(200);
  expect(res.json()).toEqual({ tiles: 2, collisions: 1 });
});

it('GET /api/layers/:id/stats returns 404 for an unknown layer', async () => {
  const res = await app.inject({ method: 'GET', url: '/api/layers/nonexistent/stats' });
  expect(res.statusCode).toBe(404);
});
```

(`CollisionShape.type` is the enum `WALL | HAZARD | WATER`; `metadata` defaults to `{}` so it can be omitted.)

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @playglim/server exec vitest run tests/routes/layers.test.ts`
Expected: both new tests FAIL with status 404 mismatch / route not found. All other tests PASS.

- [ ] **Step 3: Implement the stats route**

In `packages/server/src/routes/layers.ts`, add directly after the `app.patch('/api/layers/:id', ...)` block:

```typescript
  app.get('/api/layers/:id/stats', async (request, reply) => {
    const { id } = request.params as { id: string };
    const layer = await prisma.layer.findUnique({ where: { id }, select: { id: true } });
    if (!layer) return reply.code(404).send({ error: 'Layer not found' });
    const [tiles, collisions] = await Promise.all([
      prisma.tile.count({ where: { layerId: id } }),
      prisma.collisionShape.count({ where: { layerId: id } }),
    ]);
    return { tiles, collisions };
  });
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @playglim/server exec vitest run tests/routes/layers.test.ts`
Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/routes/layers.ts packages/server/tests/routes/layers.test.ts
git commit -m "feat(server): add GET /api/layers/:id/stats with tile and collision counts

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 4: Editor — stats-based delete confirmation and locked parallax slider

**Files:**
- Modify: `packages/editor-web/src/api/client.ts:38` (after `deleteLayer`)
- Modify: `packages/editor-web/src/components/LayersPanel.tsx`
- Modify: `packages/editor-web/src/App.css` (after line 547, `.layer-prop-value`)

There are no editor-web unit tests; verification is the TypeScript build.

- [ ] **Step 1: Add the API client function**

In `packages/editor-web/src/api/client.ts`, directly after the `deleteLayer` line:

```typescript
  getLayerStats: (id: string) =>
    request<{ tiles: number; collisions: number }>(`/layers/${id}/stats`),
```

- [ ] **Step 2: Use stats in the delete confirmation**

In `packages/editor-web/src/components/LayersPanel.tsx`, replace `requestDelete` (lines 82-92):

```typescript
  const requestDelete = async () => {
    if (!selected || selected.id === level.spawnLayerId) return;
    const stats = await api.getLayerStats(selected.id);
    setConfirmMessage(
      `Delete layer "${selected.name}"? This removes ${stats.tiles} tiles and ${stats.collisions} collision shapes.`,
    );
  };
```

- [ ] **Step 3: Disable the parallax slider on the spawn layer**

In the same file, directly after the `const selected: Layer | undefined = ...` line (line 50), add:

```typescript
  const isSelectedSpawn = !!selected && selected.id === level.spawnLayerId;
```

Then replace the parallax `<div className="layer-prop">` block (lines 189-195) with:

```tsx
          <div className="layer-prop">
            <label htmlFor="layer-parallax">Parallax</label>
            <input id="layer-parallax" type="range" min={0} max={2} step={0.05}
              value={draftProps.parallax ?? selected.parallax}
              disabled={isSelectedSpawn}
              onChange={(e) => changeProp({ parallax: Number(e.target.value) })} />
            <span className="layer-prop-value">{(draftProps.parallax ?? selected.parallax).toFixed(2)}</span>
          </div>
          {isSelectedSpawn && (
            <p className="layer-prop-hint">Spawn layer is locked to parallax 1</p>
          )}
```

- [ ] **Step 4: Add the hint style**

In `packages/editor-web/src/App.css`, directly after the `.layer-prop-value` rule (line 547):

```css
.layer-prop-hint { font-size: 11px; color: var(--text-muted); margin: 0; }
```

- [ ] **Step 5: Verify the editor builds**

Run: `pnpm --filter @playglim/editor-web build`
Expected: exits 0 (tsc -b and vite build succeed). Note: the working tree contains unrelated WIP in `App.tsx`/`Toolbar.tsx`; if the build fails, confirm the error points at a file from this task before changing anything, and report otherwise.

- [ ] **Step 6: Commit**

```bash
git add packages/editor-web/src/api/client.ts packages/editor-web/src/components/LayersPanel.tsx packages/editor-web/src/App.css
git commit -m "feat(editor-web): server-side layer stats for delete dialog, lock spawn layer parallax slider

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

Note: `App.css` may already contain unrelated WIP modifications; staging the whole file is acceptable ONLY if `git diff packages/editor-web/src/App.css` shows nothing beyond the `.layer-prop-hint` rule. Otherwise use `git add -p packages/editor-web/src/App.css` and stage only the hint hunk.

---

### Task 5: Editor — refetch level after placing spawn

**Files:**
- Modify: `packages/editor-web/src/stores/level.store.ts`
- Modify: `packages/editor-web/src/editor/tools/PlaceSpawnTool.ts`

- [ ] **Step 1: Add `refreshCurrentLevel` to the level store**

In `packages/editor-web/src/stores/level.store.ts`:

Add to the `LevelState` interface (after `selectLevel`):

```typescript
  refreshCurrentLevel: () => Promise<void>;
```

Add the implementation after `selectLevel` in the store body:

```typescript
  refreshCurrentLevel: async () => {
    const level = get().currentLevel;
    if (!level) return;
    const full = await api.getLevel(level.id);
    set({ currentLevel: full });
  },
```

- [ ] **Step 2: Use it in PlaceSpawnTool**

Replace `onPointerDown` in `packages/editor-web/src/editor/tools/PlaceSpawnTool.ts`:

```typescript
  async onPointerDown(e: ToolEvent) {
    const level = useLevelStore.getState().currentLevel;
    if (!level) return;
    const activeLayerId = useEditorStore.getState().activeLayerId;
    const updated = await api.updateLevel(level.id, {
      spawnX: e.worldX,
      spawnY: e.worldY,
      ...(activeLayerId ? { spawnLayerId: activeLayerId } : {}),
    });
    // Refetch the full level: the server resets the spawn layer's parallax
    // to 1, and the PATCH response carries no layers.
    await useLevelStore.getState().refreshCurrentLevel();
    this.editor.renderSpawnMarker?.(updated.spawnX, updated.spawnY);
  }
```

(This also fixes a latent issue: the old code stored the bare PATCH response as `currentLevel`, which has no `layers`/`tiles` relations.)

- [ ] **Step 3: Verify the editor builds**

Run: `pnpm --filter @playglim/editor-web build`
Expected: exits 0.

- [ ] **Step 4: Commit**

```bash
git add packages/editor-web/src/stores/level.store.ts packages/editor-web/src/editor/tools/PlaceSpawnTool.ts
git commit -m "fix(editor-web): refetch level after placing spawn so parallax reset is reflected

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 6: Final verification

- [ ] **Step 1: Server tests for the touched suite**

Run: `pnpm --filter @playglim/server exec vitest run tests/routes/layers.test.ts tests/routes/levels.test.ts`
Expected: all PASS.

- [ ] **Step 2: Editor build**

Run: `pnpm --filter @playglim/editor-web build`
Expected: exits 0.

- [ ] **Step 3: Confirm no unrelated files were committed**

Run: `git log --stat -5` and `git status`
Expected: the five commits from this plan touch only the files listed in this plan; the unrelated WIP files are still modified-uncommitted in the working tree.
