# Glim Editor Additions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Bring the editor up to the spec's MVP feature list — add a layer switcher (BG/GAME/FG) for tile placement, the EXIT collision type, a place-spawn tool with visual marker, and three top-bar actions: Play (open player-web in a new tab), Export (download `.glim`), Import (paste `.glim` URL). Also extend the server's level PATCH endpoint to accept `spawnX/spawnY/authorName` so the place-spawn tool can persist its changes.

**Architecture:** UI changes are in `packages/editor-web` (React + Pixi). State lives in the existing Zustand `editor.store`. New tool follows the existing BaseTool pattern (just a click handler that PATCH's the level). Top-bar buttons are plain DOM (no Pixi). Server PATCH gains a few additional accepted fields with a Fastify schema update.

**Tech Stack:** React 19, Pixi 8, Zustand 5, TypeScript 5.7, Fastify 5.

**Source spec:** `docs/superpowers/specs/2026-04-26-glim-oss-relaunch-design.md` (sections "Editor (`editor-web`) MVP additions" and parts of "Editor additions: layer switcher, EXIT collision type, place-spawn tool, Play button, Export button, Import-from-URL UI").

---

## Pre-flight notes

- Plans #1–#4 are complete. Player-web works at `:5174/?levelId=X`.
- The editor runs at Vite default `:5173` via `pnpm --filter @playglim/editor-web dev`.
- The user works directly on `main`. No worktree.
- Editor changes are visual; final verification is manual in a browser.

---

## Task 1: Pre-flight + server PATCH accepts spawn/authorName

**Files:**
- Modify: `packages/server/src/routes/levels.ts`
- Modify: `packages/server/tests/routes/levels.test.ts`

- [ ] **Step 1: Pre-flight checks**

```bash
git status --short
docker compose ps
pnpm test 2>&1 | grep -E "Tests|Test Files"
git log -1 --oneline
```

Expected: clean tree, postgres+minio healthy, 70 tests pass. Note baseline.

- [ ] **Step 2: Extend the PATCH /api/levels/:id route**

In `packages/server/src/routes/levels.ts`, find the PATCH handler:

```ts
app.patch('/api/levels/:id', async (request, reply) => {
  const { id } = request.params as { id: string };
  const data = request.body as { name?: string; stylePrompt?: string; themePrompt?: string };
  const level = await prisma.level.update({ where: { id }, data });
  return level;
});
```

Replace the `data` cast type with one that allows the new fields, and pass them through:

```ts
app.patch('/api/levels/:id', async (request, reply) => {
  const { id } = request.params as { id: string };
  const data = request.body as {
    name?: string;
    stylePrompt?: string;
    themePrompt?: string;
    authorName?: string;
    spawnX?: number;
    spawnY?: number;
    publishedAt?: string | null;
  };
  const level = await prisma.level.update({
    where: { id },
    data: {
      ...data,
      publishedAt: data.publishedAt === null ? null
        : data.publishedAt ? new Date(data.publishedAt) : undefined,
    },
  });
  return level;
});
```

- [ ] **Step 3: Add a test for the new fields**

Read `packages/server/tests/routes/levels.test.ts` to see existing patterns. Append a new test case to the existing PATCH describe block (or add one if missing):

```ts
it('PATCH /api/levels/:id accepts spawn coordinates and authorName', async () => {
  const created = await prisma.level.create({ data: { name: 'L' } });
  const res = await app.inject({
    method: 'PATCH',
    url: `/api/levels/${created.id}`,
    payload: { spawnX: 100, spawnY: 200, authorName: 'alice' },
  });
  expect(res.statusCode).toBe(200);
  const updated = await prisma.level.findUnique({ where: { id: created.id } });
  expect(updated!.spawnX).toBe(100);
  expect(updated!.spawnY).toBe(200);
  expect(updated!.authorName).toBe('alice');
});
```

- [ ] **Step 4: Run server tests**

```bash
pnpm --filter @playglim/server test
```

Expected: all green (57 with new test).

- [ ] **Step 5: Commit**

```bash
git add packages/server
git commit -m "feat(server): extend PATCH /api/levels/:id to accept spawn coords, authorName, publishedAt"
```

---

## Task 2: Editor — EXIT collision type wired through store + UI + Pixi layer

**Files:**
- Modify: `packages/editor-web/src/stores/editor.store.ts`
- Modify: `packages/editor-web/src/components/LeftToolbar.tsx`
- Read/possibly modify: `packages/editor-web/src/editor/CollisionLayer.ts` (only if it has a hardcoded color list that misses EXIT)

- [ ] **Step 1: Update store types**

Edit `packages/editor-web/src/stores/editor.store.ts`. Replace every `'WALL' | 'HAZARD' | 'WATER'` with `'WALL' | 'HAZARD' | 'WATER' | 'EXIT'`. There are at least two occurrences (interface + setter parameter type).

Also consider importing the `CollisionType` type from `@playglim/shared` and reusing it instead of inlining the union. If the rest of the file uses inline unions, stay consistent rather than introducing a one-off import.

- [ ] **Step 2: Add EXIT to the LeftToolbar's collision-type picker**

Edit `packages/editor-web/src/components/LeftToolbar.tsx`. Find the `COLLISION_TYPES` array:

```ts
const COLLISION_TYPES = [
  { id: 'WALL' as const, color: '#22c55e', label: 'Wall' },
  { id: 'HAZARD' as const, color: '#ef4444', label: 'Hazard' },
  { id: 'WATER' as const, color: '#3b82f6', label: 'Water' },
];
```

Append:

```ts
  { id: 'EXIT' as const, color: '#facc15', label: 'Exit' },
```

(Color matches the player character — yellow signals "go here".)

- [ ] **Step 3: Verify CollisionLayer renders EXIT**

```bash
grep -n "WATER\|HAZARD\|WALL" packages/editor-web/src/editor/CollisionLayer.ts
```

If the file references `COLLISION_DISPLAY` from `@playglim/shared`, the EXIT case is automatic (Plan #2 added EXIT to that constant). If it has its own inline color map, add EXIT there too.

- [ ] **Step 4: Build**

```bash
pnpm --filter @playglim/editor-web build
```

Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add packages/editor-web
git commit -m "feat(editor-web): add EXIT collision type to picker and store"
```

---

## Task 3: Place-spawn tool

**Files:**
- Modify: `packages/editor-web/src/stores/editor.store.ts` (add 'place-spawn' to ToolType)
- Modify: `packages/editor-web/src/components/LeftToolbar.tsx` (add tool button)
- Create: `packages/editor-web/src/editor/tools/PlaceSpawnTool.ts`
- Modify: `packages/editor-web/src/editor/EditorApp.ts` (wire the tool, render spawn marker)
- Modify: `packages/editor-web/src/api/client.ts` (`updateLevel` must accept spawnX/spawnY)

- [ ] **Step 1: Add 'place-spawn' to the ToolType union**

In `editor.store.ts`:

```ts
export type ToolType = 'pan' | 'select-area' | 'sketch-brush' | 'collision-polygon' | 'place-spawn';
```

- [ ] **Step 2: Add tool button to LeftToolbar**

In `LeftToolbar.tsx`'s TOOLS array:

```ts
{ id: 'place-spawn' as const, icon: '📍', label: 'Place Spawn' },
```

(Round pin icon U+1F4CD.)

- [ ] **Step 3: Update `updateLevel` API typing**

In `packages/editor-web/src/api/client.ts`, find `updateLevel`:

```ts
updateLevel: (id: string, data: { name?: string; stylePrompt?: string; themePrompt?: string }) =>
  request<any>(`/levels/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
```

Extend the type:

```ts
updateLevel: (id: string, data: {
  name?: string; stylePrompt?: string; themePrompt?: string;
  authorName?: string; spawnX?: number; spawnY?: number;
}) =>
  request<any>(`/levels/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
```

- [ ] **Step 4: Create the PlaceSpawnTool**

Read an existing tool (e.g. `packages/editor-web/src/editor/tools/PanTool.ts` or `CollisionPolygonTool.ts`) to learn the BaseTool API. Then create:

```bash
cat > packages/editor-web/src/editor/tools/PlaceSpawnTool.ts <<'TS_EOF'
import { BaseTool } from './BaseTool.js';
import { api } from '../../api/client.js';
import { useLevelStore } from '../../stores/level.store.js';

export class PlaceSpawnTool extends BaseTool {
  async onPointerDown(worldX: number, worldY: number) {
    const levelId = useLevelStore.getState().currentLevel?.id;
    if (!levelId) return;
    await api.updateLevel(levelId, { spawnX: worldX, spawnY: worldY });
    // Notify the level store so the marker re-renders
    const reloaded = await api.listLevels();
    const updated = reloaded.find((l: any) => l.id === levelId);
    if (updated) useLevelStore.getState().setCurrentLevel(updated);
  }
}
TS_EOF
```

(Adjust the BaseTool method names if `onPointerDown` is wrong — read the existing tools first to confirm the actual signature. If a level store API differs, adapt.)

- [ ] **Step 5: Render spawn marker in EditorApp**

The spawn marker is a small visible icon at `(level.spawnX, level.spawnY)`. Read `packages/editor-web/src/editor/EditorApp.ts` to find where layers are added. Add a new method `updateSpawnMarker(x, y)` that draws (or moves) a Pixi Graphics object — a yellow circle with crosshairs is enough. Subscribe to level changes so when the level loads / spawn updates, the marker repositions.

```ts
import { Graphics } from 'pixi.js';
// ... in EditorApp class
private spawnMarker?: Graphics;

private renderSpawnMarker(x: number, y: number) {
  if (!this.spawnMarker) {
    this.spawnMarker = new Graphics();
    this.viewport.addChild(this.spawnMarker);
  }
  this.spawnMarker.clear();
  this.spawnMarker.circle(0, 0, 12).fill({ color: 0xfacc15, alpha: 0.8 }).stroke({ color: 0xffffff, width: 2 });
  this.spawnMarker.position.set(x, y);
}
```

Wire it: whenever the level data is loaded / updated, call `renderSpawnMarker(level.spawnX, level.spawnY)`. Also instantiate `PlaceSpawnTool` and add it to the tool registry / dispatch map (whatever pattern EditorApp uses — look at how other tools are registered).

- [ ] **Step 6: Build**

```bash
pnpm --filter @playglim/editor-web build
```

Expected: exit 0.

- [ ] **Step 7: Commit**

```bash
git add packages/editor-web
git commit -m "feat(editor-web): add place-spawn tool with visual marker"
```

---

## Task 4: Layer switcher (BG / GAME / FG) for tile placement

**Files:**
- Modify: `packages/editor-web/src/stores/editor.store.ts` (add `activeTileLayer`)
- Modify: `packages/editor-web/src/components/LeftToolbar.tsx` (add 3-button group)
- Modify: `packages/editor-web/src/api/client.ts` (createTile / generateImage must include `layer`)
- Modify: any code that creates new tiles (likely the AI generation flow)

- [ ] **Step 1: Add `activeTileLayer` to the store**

```ts
import type { TileLayer } from '@playglim/shared';
// ...
interface EditorState {
  // ...existing...
  activeTileLayer: TileLayer;
  setActiveTileLayer: (layer: TileLayer) => void;
}
// in defaults:
activeTileLayer: 'GAME',
// in actions:
setActiveTileLayer: (activeTileLayer) => set({ activeTileLayer }),
```

- [ ] **Step 2: Add the layer-switcher UI to LeftToolbar**

Add a new top-of-toolbar group (above the tool buttons):

```tsx
const LAYERS: { id: TileLayer; label: string }[] = [
  { id: 'BACKGROUND', label: 'BG' },
  { id: 'GAME', label: 'Game' },
  { id: 'FOREGROUND', label: 'FG' },
];

// inside the component JSX, before the TOOLS map:
<div className="layer-switcher">
  {LAYERS.map((l) => (
    <button key={l.id} className={`layer-btn ${activeTileLayer === l.id ? 'active' : ''}`}
      onClick={() => setActiveTileLayer(l.id)} title={`Active layer: ${l.id}`}>
      {l.label}
    </button>
  ))}
</div>
```

(Add the appropriate hooks for `activeTileLayer` and `setActiveTileLayer` at the top of the component.)

- [ ] **Step 3: Pass layer to AI tile generation**

The server-side `POST /api/generate/image` creates a Tile. It currently does not accept `layer` from the client (or maybe defaults to GAME). Check `packages/server/src/routes/generate.ts` to find where the Tile is created — add a `layer` field that defaults to `GAME` if not provided.

In the editor's API client, extend `generateImage`:

```ts
generateImage: (data: {
  levelId: string; x: number; y: number; width: number; height: number;
  prompt: string; sketchImage?: string; outputSize: string; layer?: 'BACKGROUND' | 'GAME' | 'FOREGROUND';
}) =>
  request<{ tileId: string; imageUrl: string }>('/generate/image', { method: 'POST', body: JSON.stringify(data) }),
```

In whichever component triggers generation (likely `PromptEditor` or `SidePanel`), include `layer: useEditorStore.getState().activeTileLayer` in the payload.

- [ ] **Step 4: Build**

```bash
pnpm --filter @playglim/editor-web build
pnpm --filter @playglim/server build
```

Expected: both exit 0.

- [ ] **Step 5: Commit**

```bash
git add packages/editor-web packages/server
git commit -m "feat(editor-web): add layer switcher (BG/GAME/FG) for new tile placement"
```

---

## Task 5: Top-bar Play / Export / Import buttons

**Files:**
- Modify: `packages/editor-web/src/components/Toolbar.tsx`
- Modify: `packages/editor-web/src/api/client.ts` (`exportLevel`, `importLevelFromUrl`)
- Optional create: `packages/editor-web/src/components/ImportUrlDialog.tsx`

- [ ] **Step 1: Add API methods**

In `packages/editor-web/src/api/client.ts`, add to the `api` object:

```ts
exportLevelUrl: (id: string) => `${BASE}/levels/${id}/export`,
importLevelFromUrl: (url: string) =>
  request<{ levelId: string }>('/levels/import-url', {
    method: 'POST', body: JSON.stringify({ url }),
  }),
```

- [ ] **Step 2: Add the three buttons to Toolbar**

Read the current Toolbar.tsx (small file). Add three buttons in the right-side area (between the cursor coords display and the Settings gear). Use simple text + icon for each:

```tsx
const PLAYER_URL = (import.meta.env.VITE_PLAYER_URL as string | undefined) ?? 'http://localhost:5174';
// inside Toolbar component, after the cursor coords spans:

{currentLevel && (
  <>
    <button className="toolbar-action"
      onClick={() => window.open(`${PLAYER_URL}/?levelId=${currentLevel.id}`, '_blank')}
      title="Play this level">
      Play
    </button>
    <a className="toolbar-action"
      href={api.exportLevelUrl(currentLevel.id)}
      download={`${currentLevel.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.glim`}
      title="Download this level as a .glim bundle">
      Export
    </a>
    <button className="toolbar-action"
      onClick={async () => {
        const url = window.prompt('Paste a .glim URL to import:');
        if (!url) return;
        try {
          const result = await api.importLevelFromUrl(url);
          alert(`Imported. New level id: ${result.levelId}`);
          window.location.reload();
        } catch (e) {
          alert(`Import failed: ${(e as Error).message}`);
        }
      }}
      title="Import a .glim from URL">
      Import URL
    </button>
  </>
)}
```

(Plain `window.prompt` is the MVP UI for import; a proper dialog component is roadmap. Same for the success `alert` — function over polish at this stage.)

- [ ] **Step 3: Build**

```bash
pnpm --filter @playglim/editor-web build
```

Expected: exit 0.

- [ ] **Step 4: Commit**

```bash
git add packages/editor-web
git commit -m "feat(editor-web): add Play, Export, Import URL buttons to top toolbar"
```

---

## Task 6: Final verification

- [ ] **Step 1: Run all tests**

```bash
pnpm test
```

Expected: ~71 tests pass (no regressions).

- [ ] **Step 2: Build everything**

```bash
pnpm build
```

Expected: 6 packages build clean.

- [ ] **Step 3: Smoke test in browser**

Start backend + editor + player concurrently:

```bash
SETTINGS_ENCRYPTION_KEY=$(grep SETTINGS_ENCRYPTION_KEY .env | cut -d= -f2 | head -1) \
  pnpm --filter @playglim/server dev &
pnpm --filter @playglim/editor-web dev &
pnpm --filter @playglim/player-web dev &
sleep 5
echo "Editor: http://localhost:5173"
echo "Player: http://localhost:5174"
```

Tell the user to verify in browser:
- Editor shows the layer switcher (BG/GAME/FG) at the top of LeftToolbar
- Place-spawn tool icon (pin) appears in tools list
- Selecting EXIT from collision picker shows yellow color
- Top toolbar has Play / Export / Import URL buttons (when a level is selected)
- Clicking Play opens player-web in new tab
- Clicking Export downloads a `.glim` file
- Place-spawn click on canvas updates the marker visibly
- Layer switcher selection changes which depth-layer new tiles go to

---

## Done criteria

1. `pnpm build` clean for 6 packages.
2. `pnpm test` passes (~71 tests).
3. Editor LeftToolbar has a layer switcher (BG/GAME/FG), the EXIT collision type, and a place-spawn tool button.
4. PATCH /api/levels/:id accepts spawnX/spawnY/authorName/publishedAt.
5. Top toolbar has Play (opens player-web tab), Export (downloads .glim), Import URL (prompt + POST).
6. Clicking on canvas with place-spawn tool updates spawn position visibly.
7. All commits on `main`.
