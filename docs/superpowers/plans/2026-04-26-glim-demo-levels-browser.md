# Glim Demo Levels Browser Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Give a self-hoster who has no AI keys configured a one-click way to import a curated set of demo levels from a separate GitHub repository (`playglim/demo-levels`) so they have something to play with immediately. Adds a "Browse demos" button to the editor's top toolbar that opens a dialog listing available demos and imports the chosen one via the existing POST /api/levels/import-url endpoint.

**Architecture:** The demo content lives in a separate repo, `playglim/demo-levels`, organized as one folder per demo containing `level.json + assets/`. A small `index.json` at the root lists the demos with metadata. A GitHub Action (or manual script) zips each folder into a `.glim` file and publishes the URLs in `index.json`. The editor fetches `index.json` from `https://raw.githubusercontent.com/playglim/demo-levels/main/index.json` (configurable via `VITE_DEMO_LEVELS_INDEX_URL`), renders the list, and on click POSTs the chosen .glim URL to `/api/levels/import-url`.

For MVP, the demo-levels repo doesn't have to exist yet. We seed a stub `demo-levels/` directory in this repo with one example bundle and an index.json so the dialog has something to render during local development; production deployment of the separate repo is a follow-up step the user does manually.

**Tech Stack:** React 19, TypeScript, Fastify (already shipping import-url endpoint).

**Source spec:** `docs/superpowers/specs/2026-04-26-glim-oss-relaunch-design.md` (sections "Demo content distribution" and "Import endpoint").

---

## Pre-flight notes

- The user works directly on `main`. No worktree.
- The Glim docker stack must be running (`docker compose up -d postgres minio`).
- POST /api/levels/import-url already exists from Plan #3.
- `api.importLevelFromUrl` already exists in editor-web from Plan #5.
- Demo content created in this plan is intentionally minimal — one tutorial level, no AI imagery — to prove the import flow works without consuming AI credits.

---

## Task 1: Pre-flight + create stub demo-levels directory

**Files:**
- Create: `demo-levels/README.md`
- Create: `demo-levels/index.json`
- Create: `demo-levels/tutorial/level.json`
- Create: `demo-levels/tutorial/assets/.gitkeep` (empty placeholder)

- [ ] **Step 1: Pre-flight**

```bash
git status --short
docker compose ps
pnpm test 2>&1 | grep -E "Tests|Test Files"
git log -1 --oneline
```

Expected: clean tree, postgres+minio healthy, 71 tests pass.

- [ ] **Step 2: Create the demo-levels directory + README**

Run:

```bash
mkdir -p demo-levels/tutorial/assets
cat > demo-levels/README.md <<'MD_EOF'
# Glim Demo Levels (stub)

This directory holds curated example levels in `.glim` format. Each subdirectory
is one level: it contains a `level.json` (the canonical bundle JSON) plus an
`assets/` folder with the tile images referenced by `imageRef` paths.

`index.json` at the root lists the available demos with metadata and the URL
where their built `.glim` ZIP can be downloaded from.

## How this is meant to live

Long-term, this content moves to a separate repository `playglim/demo-levels`.
The editor's "Browse demos" feature fetches `index.json` from
`https://raw.githubusercontent.com/playglim/demo-levels/main/index.json` and
imports the chosen `.glim` via the server's POST /api/levels/import-url
endpoint.

For local development, point `VITE_DEMO_LEVELS_INDEX_URL` at a local URL
(e.g. served via `python3 -m http.server` from this directory) to test the
flow without a network round-trip.

## Building a `.glim` from a directory

```bash
cd demo-levels/<demo-name>
zip -r ../<demo-name>.glim level.json assets/
```

That's it — the import endpoint accepts any HTTPS URL serving such a ZIP.
MD_EOF
```

- [ ] **Step 3: Create the tutorial level.json**

A barebones level: flat ground (WALL), one HAZARD spike, EXIT on the right. No tiles (no AI art). Spawn at left.

```bash
cat > demo-levels/tutorial/level.json <<'JSON_EOF'
{
  "version": 1,
  "name": "Tutorial",
  "author": "Glim",
  "stylePrompt": "",
  "themePrompt": "",
  "spawn": { "x": -200, "y": 0 },
  "tiles": [],
  "collisionShapes": [
    { "type": "WALL", "vertices": [[-400, 100], [400, 100], [400, 150], [-400, 150]] },
    { "type": "HAZARD", "vertices": [[0, 80], [40, 80], [20, 100]] },
    { "type": "EXIT", "vertices": [[300, 50], [380, 50], [380, 100], [300, 100]] }
  ]
}
JSON_EOF
touch demo-levels/tutorial/assets/.gitkeep
```

- [ ] **Step 4: Create index.json**

The `url` field in each entry is where the `.glim` ZIP would be downloaded from. For the stub, point at a local file URL so the dev flow works without a deployed repo:

```bash
cat > demo-levels/index.json <<'JSON_EOF'
{
  "version": 1,
  "demos": [
    {
      "id": "tutorial",
      "name": "Tutorial",
      "author": "Glim",
      "description": "A flat platform with one spike to jump over and an exit on the right. No tiles, just geometry — proves the import flow works without consuming AI credits.",
      "url": "https://raw.githubusercontent.com/playglim/demo-levels/main/tutorial.glim"
    }
  ]
}
JSON_EOF
```

- [ ] **Step 5: Commit**

```bash
git add demo-levels/
git commit -m "chore(demo-levels): seed stub directory with tutorial demo"
```

ONE commit only.

---

## Task 2: API client + dialog component

**Files:**
- Modify: `packages/editor-web/src/api/client.ts`
- Create: `packages/editor-web/src/components/BrowseDemosDialog.tsx`

- [ ] **Step 1: Add demo-index fetcher to API client**

Add to the `api` object in `packages/editor-web/src/api/client.ts`:

```ts
fetchDemoIndex: async (indexUrl: string): Promise<{
  version: number;
  demos: Array<{
    id: string; name: string; author: string;
    description: string; url: string;
  }>;
}> => {
  const res = await fetch(indexUrl);
  if (!res.ok) throw new Error(`Failed to load demo index: HTTP ${res.status}`);
  return res.json();
},
```

(Note: this calls the demo URL directly from the browser, NOT via our /api proxy. The CORS behavior of the demo host matters — GitHub raw serves with permissive CORS by default, so this works for `raw.githubusercontent.com`.)

- [ ] **Step 2: Create the dialog component**

```bash
cat > packages/editor-web/src/components/BrowseDemosDialog.tsx <<'TSX_EOF'
import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useLevelStore } from '../stores/level.store.js';

const DEFAULT_INDEX_URL =
  (import.meta.env.VITE_DEMO_LEVELS_INDEX_URL as string | undefined)
  ?? 'https://raw.githubusercontent.com/playglim/demo-levels/main/index.json';

interface DemoEntry {
  id: string; name: string; author: string;
  description: string; url: string;
}

interface BrowseDemosDialogProps {
  onClose: () => void;
}

export function BrowseDemosDialog({ onClose }: BrowseDemosDialogProps) {
  const [demos, setDemos] = useState<DemoEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const loadLevels = useLevelStore((s) => s.loadLevels);

  useEffect(() => {
    let cancelled = false;
    api.fetchDemoIndex(DEFAULT_INDEX_URL)
      .then((data) => { if (!cancelled) setDemos(data.demos); })
      .catch((e) => { if (!cancelled) setError((e as Error).message); });
    return () => { cancelled = true; };
  }, []);

  const onImport = async (demo: DemoEntry) => {
    setImportingId(demo.id);
    try {
      await api.importLevelFromUrl(demo.url);
      await loadLevels();
      onClose();
    } catch (e) {
      setError(`Import failed: ${(e as Error).message}`);
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <h2>Browse demo levels</h2>
        {error && <p className="error">{error}</p>}
        {!demos && !error && <p>Loading...</p>}
        {demos && demos.length === 0 && <p>No demos available.</p>}
        {demos && demos.map((d) => (
          <div key={d.id} className="demo-entry">
            <h3>{d.name}</h3>
            <p className="demo-author">by {d.author}</p>
            <p>{d.description}</p>
            <button
              className="toolbar-action"
              disabled={importingId !== null}
              onClick={() => onImport(d)}>
              {importingId === d.id ? 'Importing...' : 'Import'}
            </button>
          </div>
        ))}
        <button className="toolbar-action" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
TSX_EOF
```

- [ ] **Step 3: Build verify**

```bash
pnpm --filter @playglim/editor-web build
```

Expected: exit 0.

- [ ] **Step 4: Commit**

```bash
git add packages/editor-web
git commit -m "feat(editor-web): add fetchDemoIndex API + BrowseDemosDialog component"
```

---

## Task 3: Wire "Browse demos" button into Toolbar

**Files:**
- Modify: `packages/editor-web/src/components/Toolbar.tsx`

- [ ] **Step 1: Add the button + dialog state**

Modify `Toolbar.tsx` to add a `useState` for showing the dialog, render the button, and conditionally render the dialog:

```tsx
import { useState } from 'react';
import { BrowseDemosDialog } from './BrowseDemosDialog.js';
// ... inside Toolbar component:
const [showDemos, setShowDemos] = useState(false);
// ... in JSX, near Import URL button:
<button className="toolbar-action" onClick={() => setShowDemos(true)} title="Browse curated demo levels">
  Demos
</button>
// ... at end of header content:
{showDemos && <BrowseDemosDialog onClose={() => setShowDemos(false)} />}
```

(Insert the `Demos` button next to `Import URL` since they're conceptually related.)

- [ ] **Step 2: Build**

```bash
pnpm --filter @playglim/editor-web build
```

Expected: exit 0.

- [ ] **Step 3: Commit**

```bash
git add packages/editor-web
git commit -m "feat(editor-web): add 'Demos' button to top toolbar opening BrowseDemosDialog"
```

---

## Task 4: Final smoke verification

- [ ] **Step 1: Build everything**

```bash
pnpm build
```

Expected: 6 packages build clean.

- [ ] **Step 2: Run tests**

```bash
pnpm test
```

Expected: still 71 tests pass.

- [ ] **Step 3: Manual smoke instructions for the user**

Print the following to console:

```
=================================================================
MANUAL VERIFICATION
=================================================================

1. Start backend: SETTINGS_ENCRYPTION_KEY=... pnpm --filter @playglim/server dev
2. Start editor:  pnpm --filter @playglim/editor-web dev
3. Open http://localhost:5173 in a browser
4. Click 'Demos' in the top toolbar
5. Expected: dialog opens. Either:
   - Lists 1 demo ('Tutorial') if playglim/demo-levels has been deployed
     and serves index.json
   - Shows 'Failed to load demo index: HTTP 404' if the repo doesn't
     exist yet (expected at this point — set up the repo as a follow-up)

To test against the local stub instead of the GitHub URL, run a static
server in the demo-levels/ directory:

  cd demo-levels && python3 -m http.server 8000

Then set VITE_DEMO_LEVELS_INDEX_URL=http://localhost:8000/index.json in
the editor environment and restart the dev server.
=================================================================
```

---

## Done criteria

1. `demo-levels/` directory exists in the repo with README, `index.json`, and one tutorial level (level.json + assets/).
2. `pnpm build` clean for 6 packages.
3. `pnpm test` passes (71).
4. Top toolbar has a `Demos` button that opens `BrowseDemosDialog`.
5. The dialog fetches `VITE_DEMO_LEVELS_INDEX_URL` (or the GitHub raw default) and renders the demos list.
6. Clicking Import on a demo POSTs to /api/levels/import-url and reloads the level list.
7. All commits on `main`.

## Out of scope (handled by user manually)

- Creating the actual `playglim/demo-levels` repo on GitHub.
- The GitHub Action that builds `.glim` ZIPs from each demo subdirectory.
- Hosting the `.glim` files (as GitHub Release assets, raw, or a CDN).

These are deployment steps the user does once, after which `index.json` URLs become resolvable and the editor's Demos dialog starts showing real options.
