# Prompt Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clickable Style+Theme example presets with preview images in the editor, plus a developer-only server endpoint that generates the preview images through the existing AI pipeline.

**Architecture:** Preset definitions live in `@playglim/shared` and are imported by both editor-web (gallery UI) and server (preview generation). Preview images are committed static files under `packages/editor-web/public/preset-previews/`, generated on demand by a dev-guarded Fastify route that reuses `AiFactory`/`AIService`. Spec: `docs/superpowers/specs/2026-06-07-prompt-presets-design.md`.

**Tech Stack:** TypeScript, Fastify, sharp, React + Zustand, Vitest. Work directly on `main` (user preference). No emoji anywhere, including commits.

**Conventions:**
- Run all commands from the repo root `/Users/mariusz/Projects/GitHub/embers-of-life`.
- Server tests need `pnpm --filter @playglim/shared build` first (server imports shared's built output).
- Commit after each task with the message given in the task.

---

### Task 1: Preset definitions in @playglim/shared

**Files:**
- Create: `packages/shared/src/constants/prompt-presets.ts`
- Modify: `packages/shared/src/index.ts`

- [ ] **Step 1: Create the preset data module**

Create `packages/shared/src/constants/prompt-presets.ts` with exactly this content:

```ts
export interface PromptPreset {
  id: string;
  name: string;
  stylePrompt: string;
  themePrompt: string;
  /** Scene description used only when generating the preview image. */
  previewScene: string;
}

export const PROMPT_PRESETS: PromptPreset[] = [
  {
    id: 'dark-forest',
    name: 'Pixel Dark Forest',
    stylePrompt:
      'Pixel art, 32px tile resolution, limited moody palette of deep greens and blues, crisp 1px outlines, soft dithering for gradients',
    themePrompt:
      'Ancient dark forest at night, dense twisted trees, glowing mushrooms and fireflies, drifting fog, mossy roots and stones',
    previewScene:
      'A winding forest path between huge gnarled tree trunks, faint moonlight breaking through the canopy, fireflies hovering above ferns',
  },
  {
    id: 'neon-city',
    name: 'Neon City',
    stylePrompt:
      'Cyberpunk digital painting, high contrast neon glow, wet reflective surfaces, cinematic lighting, sharp detail',
    themePrompt:
      'Rainy futuristic megacity at night, holographic billboards, narrow alleys, steam vents, tangled cables overhead',
    previewScene:
      'A neon-lit alley with glowing signs in pink and cyan, rain puddles reflecting the lights, a noodle stand under an awning',
  },
  {
    id: 'desert-ruins',
    name: 'Watercolor Desert Ruins',
    stylePrompt:
      'Loose watercolor painting, warm sandy palette, soft bleeding edges, visible paper texture, sun-washed light',
    themePrompt:
      'Vast desert with crumbling ancient ruins, broken sandstone columns, rolling dunes, scattered palm oases, heat haze',
    previewScene:
      'Half-buried temple ruins among golden dunes, two weathered columns casting long shadows, a distant caravan under a pale sky',
  },
  {
    id: 'underwater-grotto',
    name: 'Underwater Grotto',
    stylePrompt:
      'Soft painterly style, luminous turquoise and violet palette, volumetric god rays, gentle gradients, dreamy atmosphere',
    themePrompt:
      'Deep underwater cave world, coral gardens, bioluminescent plants, drifting bubbles, schools of small fish, sunken wrecks',
    previewScene:
      'A glowing grotto with coral arches, light shafts piercing the blue water, jellyfish drifting between rock pillars',
  },
  {
    id: 'snowy-peaks',
    name: 'Low-Poly Snowy Peaks',
    stylePrompt:
      'Low-poly 3D render look, flat shaded triangles, cool pastel palette, clean silhouettes, subtle ambient occlusion',
    themePrompt:
      'High mountain range in winter, snowy peaks, pine forests, frozen lakes, wooden cabins, crisp clear air',
    previewScene:
      'A frozen lake below jagged low-poly peaks, scattered pines heavy with snow, a small cabin with smoke rising from the chimney',
  },
  {
    id: 'lava-caves',
    name: 'Lava Caves',
    stylePrompt:
      'Dark fantasy concept art, dramatic orange-on-black contrast, glowing emissive accents, rough painterly texture',
    themePrompt:
      'Volcanic underground caverns, rivers of lava, basalt columns, ember particles in the air, obsidian rock formations',
    previewScene:
      'A basalt bridge spanning a glowing lava river, embers rising into the dark, jagged obsidian spikes framing the scene',
  },
  {
    id: 'candy-kingdom',
    name: 'Candy Kingdom',
    stylePrompt:
      'Bright cartoon style, bold outlines, saturated bubblegum palette, glossy highlights, playful rounded shapes',
    themePrompt:
      'Whimsical candy land, chocolate rivers, lollipop trees, frosting-covered hills, gingerbread houses, gumdrop stones',
    previewScene:
      'A candy village street with gingerbread houses, a chocolate stream crossed by a candy-cane bridge, lollipop trees along the path',
  },
  {
    id: 'autumn-village',
    name: 'Storybook Autumn Village',
    stylePrompt:
      'Cel-shaded illustration, warm autumn palette of amber and rust, clean ink outlines, flat shadow shapes, storybook feel',
    themePrompt:
      'Cozy rural village in autumn, falling leaves, pumpkin fields, timber-framed cottages, winding dirt roads, harvest decorations',
    previewScene:
      'A village lane lined with maple trees shedding red leaves, cottages with smoking chimneys, pumpkins stacked by wooden fences',
  },
];
```

- [ ] **Step 2: Export from the shared index**

In `packages/shared/src/index.ts`, after the line
`export { COLLISION_DISPLAY } from './constants/collision-types.js';`
add:

```ts
export { PROMPT_PRESETS } from './constants/prompt-presets.js';
export type { PromptPreset } from './constants/prompt-presets.js';
```

- [ ] **Step 3: Build shared and verify**

Run: `pnpm --filter @playglim/shared build`
Expected: exits 0, no type errors.

- [ ] **Step 4: Commit**

```bash
git add packages/shared/src/constants/prompt-presets.ts packages/shared/src/index.ts
git commit -m "feat(shared): add prompt preset definitions"
```

---

### Task 2: Dev route for preview generation (TDD)

**Files:**
- Create: `packages/server/tests/routes/dev.test.ts`
- Create: `packages/server/src/routes/dev.ts`

The route plugin self-guards on the `DEV_ROUTES` env var: when it is not `'1'`, registering the plugin registers nothing (requests hit 404). This keeps the guard testable; `server.ts` registers the plugin unconditionally (Task 3).

`ProvidersNotConfiguredError` maps to 409 here (spec decision; the generate routes use 400 for their own contract, do not change them).

- [ ] **Step 1: Write the failing tests**

Create `packages/server/tests/routes/dev.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { mkdtemp, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { PROMPT_PRESETS } from '@playglim/shared';
import type { AiFactory } from '../../src/ai/factory.js';
import { ProvidersNotConfiguredError } from '../../src/ai/types.js';

process.env.SETTINGS_ENCRYPTION_KEY ??= Buffer.alloc(32, 9).toString('base64');

function fakePng(): Promise<Buffer> {
  return sharp({
    create: { width: 32, height: 18, channels: 3, background: { r: 10, g: 20, b: 30 } },
  })
    .png()
    .toBuffer();
}

function fakeAiFactory(overrides: Record<string, unknown> = {}): AiFactory {
  const fakeAi = {
    processPrompt: async () => 'processed prompt',
    buildFinalPrompt: ({ prompt }: { prompt: string }) => prompt,
    generateImage: async () => fakePng(),
    ...overrides,
  };
  return { create: async () => fakeAi, invalidate: () => {} } as unknown as AiFactory;
}

async function buildApp(opts: {
  devRoutesFlag: string | undefined;
  aiFactory: AiFactory;
  previewsDir: string;
}): Promise<FastifyInstance> {
  if (opts.devRoutesFlag === undefined) {
    delete process.env.DEV_ROUTES;
  } else {
    process.env.DEV_ROUTES = opts.devRoutesFlag;
  }
  const { devRoutes } = await import('../../src/routes/dev.js');
  const app = Fastify();
  app.decorate('aiFactory', opts.aiFactory);
  await app.register(devRoutes, { previewsDir: opts.previewsDir });
  await app.ready();
  return app;
}

describe('dev routes', () => {
  let app: FastifyInstance | null = null;

  afterEach(async () => {
    if (app) await app.close();
    app = null;
    delete process.env.DEV_ROUTES;
  });

  it('preset ids are unique', () => {
    const ids = PROMPT_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('returns 404 when DEV_ROUTES is not set', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    app = await buildApp({ devRoutesFlag: undefined, aiFactory: fakeAiFactory(), previewsDir: dir });
    const res = await app.inject({ method: 'POST', url: '/api/dev/preset-previews' });
    expect(res.statusCode).toBe(404);
  });

  it('bulk generates a 768x432 webp per preset', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    app = await buildApp({ devRoutesFlag: '1', aiFactory: fakeAiFactory(), previewsDir: dir });
    const res = await app.inject({ method: 'POST', url: '/api/dev/preset-previews' });
    expect(res.statusCode).toBe(200);
    const { results } = res.json() as { results: Array<{ id: string; status: string }> };
    expect(results).toHaveLength(PROMPT_PRESETS.length);
    expect(results.every((r) => r.status === 'ok')).toBe(true);

    const files = await readdir(dir);
    expect(files.sort()).toEqual(PROMPT_PRESETS.map((p) => `${p.id}.webp`).sort());

    const meta = await sharp(path.join(dir, `${PROMPT_PRESETS[0].id}.webp`)).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(768);
    expect(meta.height).toBe(432);
  });

  it('a single preset failure does not stop the bulk run', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    let calls = 0;
    const failingFirst = fakeAiFactory({
      generateImage: async () => {
        calls += 1;
        if (calls === 1) throw new Error('provider exploded');
        return fakePng();
      },
    });
    app = await buildApp({ devRoutesFlag: '1', aiFactory: failingFirst, previewsDir: dir });
    const res = await app.inject({ method: 'POST', url: '/api/dev/preset-previews' });
    expect(res.statusCode).toBe(200);
    const { results } = res.json() as {
      results: Array<{ id: string; status: string; message?: string }>;
    };
    expect(results[0].status).toBe('error');
    expect(results[0].message).toContain('provider exploded');
    expect(results.slice(1).every((r) => r.status === 'ok')).toBe(true);
  });

  it('generates a single preset by id', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    app = await buildApp({ devRoutesFlag: '1', aiFactory: fakeAiFactory(), previewsDir: dir });
    const preset = PROMPT_PRESETS[0];
    const res = await app.inject({ method: 'POST', url: `/api/dev/preset-previews/${preset.id}` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ results: [{ id: preset.id, status: 'ok' }] });
    const files = await readdir(dir);
    expect(files).toEqual([`${preset.id}.webp`]);
  });

  it('returns 404 for an unknown preset id', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    app = await buildApp({ devRoutesFlag: '1', aiFactory: fakeAiFactory(), previewsDir: dir });
    const res = await app.inject({ method: 'POST', url: '/api/dev/preset-previews/no-such-preset' });
    expect(res.statusCode).toBe(404);
  });

  it('returns 409 when providers are not configured', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'previews-'));
    const factory = {
      create: async () => {
        throw new ProvidersNotConfiguredError(['text', 'image']);
      },
      invalidate: () => {},
    } as unknown as AiFactory;
    app = await buildApp({ devRoutesFlag: '1', aiFactory: factory, previewsDir: dir });
    const res = await app.inject({ method: 'POST', url: '/api/dev/preset-previews' });
    expect(res.statusCode).toBe(409);
    const body = res.json();
    expect(body.error).toBe('ProvidersNotConfigured');
    expect(body.missing).toEqual(['text', 'image']);
  });
});
```

- [ ] **Step 2: Run the tests, verify they fail**

Run: `pnpm --filter @playglim/server exec vitest run tests/routes/dev.test.ts`
Expected: FAIL — cannot resolve `../../src/routes/dev.js` (module does not exist). The unique-ids test may already pass; that is fine.

- [ ] **Step 3: Implement the route**

Create `packages/server/src/routes/dev.ts`:

```ts
import type { FastifyInstance, FastifyReply } from 'fastify';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { PROMPT_PRESETS, type PromptPreset } from '@playglim/shared';
import { ProvidersNotConfiguredError } from '../ai/types.js';
import type { AIService } from '../ai/service.js';

// Resolved relative to this module so it works both in the container (repo
// mounted at /app) and on the host. src/ and dist/ sit at the same depth.
const DEFAULT_PREVIEWS_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../editor-web/public/preset-previews',
);

const PREVIEW_WIDTH = 768;
const PREVIEW_HEIGHT = 432;

export interface DevRoutesOptions {
  previewsDir?: string;
}

interface PresetResult {
  id: string;
  status: 'ok' | 'error';
  message?: string;
}

export async function devRoutes(app: FastifyInstance, opts: DevRoutesOptions = {}) {
  if (process.env.DEV_ROUTES !== '1') return;

  const previewsDir = opts.previewsDir ?? DEFAULT_PREVIEWS_DIR;

  async function generatePreview(ai: AIService, preset: PromptPreset): Promise<void> {
    const processedPrompt = await ai.processPrompt({
      userDescription: preset.previewScene,
      colorMap: {},
      stylePrompt: preset.stylePrompt,
      themePrompt: preset.themePrompt,
    });
    const finalPrompt = ai.buildFinalPrompt({ prompt: processedPrompt });
    const image = await ai.generateImage({ prompt: finalPrompt, outputSize: '16:9' });
    const webp = await sharp(image)
      .resize(PREVIEW_WIDTH, PREVIEW_HEIGHT)
      .webp()
      .toBuffer();
    await mkdir(previewsDir, { recursive: true });
    await writeFile(path.join(previewsDir, `${preset.id}.webp`), webp);
  }

  async function createServiceOr409(reply: FastifyReply): Promise<AIService | null> {
    try {
      return await app.aiFactory.create();
    } catch (err) {
      if (err instanceof ProvidersNotConfiguredError) {
        reply.status(409).send({ error: 'ProvidersNotConfigured', missing: err.missing });
        return null;
      }
      throw err;
    }
  }

  app.post('/api/dev/preset-previews', async (_request, reply) => {
    const ai = await createServiceOr409(reply);
    if (!ai) return reply;

    const results: PresetResult[] = [];
    for (const preset of PROMPT_PRESETS) {
      try {
        await generatePreview(ai, preset);
        results.push({ id: preset.id, status: 'ok' });
      } catch (err) {
        results.push({
          id: preset.id,
          status: 'error',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return { results };
  });

  app.post('/api/dev/preset-previews/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const preset = PROMPT_PRESETS.find((p) => p.id === id);
    if (!preset) return reply.status(404).send({ error: 'Unknown preset id' });

    const ai = await createServiceOr409(reply);
    if (!ai) return reply;

    await generatePreview(ai, preset);
    return { results: [{ id: preset.id, status: 'ok' }] };
  });
}
```

- [ ] **Step 4: Run the tests, verify they pass**

Run: `pnpm --filter @playglim/server exec vitest run tests/routes/dev.test.ts`
Expected: all tests PASS. If other route tests require a database and fail when run together, that is out of scope — only this file must pass here.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/routes/dev.ts packages/server/tests/routes/dev.test.ts
git commit -m "feat(server): dev-only endpoint generating preset preview images"
```

---

### Task 3: Wire up dev routes and the DEV_ROUTES flag

**Files:**
- Modify: `packages/server/src/server.ts`
- Modify: `docker-compose.override.yml`

- [ ] **Step 1: Register the plugin in server.ts**

In `packages/server/src/server.ts`:

After the import line `import { settingsRoutes } from './routes/settings.js';` add:

```ts
import { devRoutes } from './routes/dev.js';
```

After the line `await app.register(settingsRoutes);` add:

```ts
await app.register(devRoutes); // self-guarded: no-op unless DEV_ROUTES=1
```

- [ ] **Step 2: Set the flag in the dev compose override**

In `docker-compose.override.yml`, in `services.server.environment`, after the line `PORT: "3001"` add:

```yaml
      DEV_ROUTES: "1"
```

- [ ] **Step 3: Verify the server package compiles**

Run: `pnpm --filter @playglim/server build`
Expected: exits 0.

- [ ] **Step 4: Commit**

```bash
git add packages/server/src/server.ts docker-compose.override.yml
git commit -m "feat(server): register dev routes behind DEV_ROUTES flag"
```

Note: `docker-compose.override.yml` has unrelated pre-existing local modifications in the working tree. Stage it anyway — the flag belongs in the committed dev override. Do NOT stage any other modified files.

---

### Task 4: PresetGalleryDialog component

**Files:**
- Create: `packages/editor-web/src/components/PresetGalleryDialog.tsx`
- Create: `packages/editor-web/public/preset-previews/.gitkeep` (empty file)
- Modify: `packages/editor-web/src/App.css` (append at end)

- [ ] **Step 1: Create the dialog component**

Create `packages/editor-web/src/components/PresetGalleryDialog.tsx`:

```tsx
import { PROMPT_PRESETS, type PromptPreset } from '@playglim/shared';

interface PresetGalleryDialogProps {
  onSelect: (preset: PromptPreset) => void;
  onClose: () => void;
}

export function PresetGalleryDialog({ onSelect, onClose }: PresetGalleryDialogProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal--presets" role="dialog" aria-modal="true"
        aria-labelledby="presets-modal-title" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2 id="presets-modal-title">Browse examples</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">&times;</button>
        </header>
        <p className="modal-status">Pick a starting style and theme. You can edit both afterwards.</p>
        <div className="preset-grid">
          {PROMPT_PRESETS.map((p) => (
            <button key={p.id} type="button" className="preset-card" onClick={() => onSelect(p)}>
              <span className="preset-card-image">
                <img src={`/preset-previews/${p.id}.webp`} alt={p.name} loading="lazy"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              </span>
              <span className="preset-card-name">{p.name}</span>
              <span className="preset-card-excerpt">{p.stylePrompt}</span>
              <span className="preset-card-excerpt">{p.themePrompt}</span>
            </button>
          ))}
        </div>
        <footer className="modal-footer">
          <button className="toolbar-action" onClick={onClose}>Close</button>
        </footer>
      </div>
    </div>
  );
}
```

The missing-image fallback works because `.preset-card-image` has its own background and a fixed aspect ratio; when the `img` hides itself on error, the neutral block remains and the name stays visible below.

- [ ] **Step 2: Create the previews directory placeholder**

Create empty file `packages/editor-web/public/preset-previews/.gitkeep`.

- [ ] **Step 3: Append gallery styles to App.css**

Append at the end of `packages/editor-web/src/App.css`. IMPORTANT: before writing, check the `:root` block at the top of App.css and substitute any variable below that does not exist with the closest existing one (e.g. if `--slate-border` is missing use `--slate-border-strong`; if `--slate-deep` is missing use `--slate-elevated`):

```css
/* Preset gallery */
.modal--presets { min-width: 640px; max-width: 880px; }

.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-lg);
  margin-bottom: var(--space-lg);
}

@media (max-width: 900px) {
  .preset-grid { grid-template-columns: repeat(2, 1fr); }
}

.preset-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  padding: 0 0 10px;
  border: 1px solid var(--slate-border);
  border-radius: 8px;
  background: var(--slate-elevated);
  cursor: pointer;
  text-align: left;
  overflow: hidden;
}

.preset-card:hover { border-color: var(--workshop-blue); }

.preset-card-image {
  display: block;
  aspect-ratio: 16 / 9;
  background: var(--slate-deep);
}

.preset-card-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.preset-card-name {
  font-weight: 600;
  padding: 4px 10px 0;
  color: var(--text-primary);
}

.preset-card-excerpt {
  padding: 0 10px;
  font-size: 12px;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.prompt-label-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}
```

(`.prompt-label-row` is used by Task 5.) Also verify `--text-primary` exists in `:root`; if the app uses a different name for primary text color, substitute it.

- [ ] **Step 4: Verify it compiles**

Run: `pnpm --filter @playglim/editor-web build`
Expected: exits 0. (The component is not referenced yet; this checks types and CSS syntax only.)

- [ ] **Step 5: Commit**

```bash
git add packages/editor-web/src/components/PresetGalleryDialog.tsx packages/editor-web/public/preset-previews/.gitkeep packages/editor-web/src/App.css
git commit -m "feat(editor-web): preset gallery dialog with card grid"
```

Note: `App.css` has unrelated pre-existing local modifications. Stage only your appended block if possible (`git add -p`); if the pre-existing hunks are entangled, stage the whole file and say so in the task report.

---

### Task 5: Wire the gallery into PromptEditor

**Files:**
- Modify: `packages/editor-web/src/components/PromptEditor.tsx`

- [ ] **Step 1: Add imports and state**

In `packages/editor-web/src/components/PromptEditor.tsx`:

Change the shared import (line 7) from:

```ts
import { SKETCH_COLORS } from '@playglim/shared';
```

to:

```ts
import { SKETCH_COLORS, type PromptPreset } from '@playglim/shared';
```

Add below the existing imports:

```ts
import { PresetGalleryDialog } from './PresetGalleryDialog.js';
```

Inside the component, next to the existing `useState` hooks (around line 48), add:

```ts
const [showPresets, setShowPresets] = useState(false);
```

- [ ] **Step 2: Add the applyPreset handler**

After `handleThemeChange` (after line 42), add:

```ts
const applyPreset = (preset: PromptPreset) => {
  if (!currentLevel) return;
  const hasContent =
    Boolean((currentLevel.stylePrompt ?? '').trim()) ||
    Boolean((currentLevel.themePrompt ?? '').trim());
  if (hasContent && !window.confirm('Replace current Style and Theme prompts?')) return;
  if (styleDebounceRef.current) clearTimeout(styleDebounceRef.current);
  if (themeDebounceRef.current) clearTimeout(themeDebounceRef.current);
  updateCurrentLevel({ stylePrompt: preset.stylePrompt, themePrompt: preset.themePrompt });
  api.updateLevel(currentLevel.id, {
    stylePrompt: preset.stylePrompt,
    themePrompt: preset.themePrompt,
  });
  setShowPresets(false);
};
```

The deliberate one-click action persists immediately (no debounce); pending debounced writes from earlier typing are cancelled so they cannot overwrite the preset a second later.

- [ ] **Step 3: Add the Browse examples button and render the dialog**

Replace the Style section JSX:

```tsx
<div className="prompt-section">
  <label className="prompt-label">Style</label>
  <textarea className="prompt-textarea" value={currentLevel.stylePrompt ?? ''}
    onChange={(e) => handleStyleChange(e.target.value)}
    placeholder="Describe the visual style..." rows={3} />
</div>
```

with:

```tsx
<div className="prompt-section">
  <div className="prompt-label-row">
    <label className="prompt-label">Style</label>
    <button type="button" className="workflow-hint-link" onClick={() => setShowPresets(true)}>
      Browse examples
    </button>
  </div>
  <textarea className="prompt-textarea" value={currentLevel.stylePrompt ?? ''}
    onChange={(e) => handleStyleChange(e.target.value)}
    placeholder="Describe the visual style..." rows={3} />
</div>
```

At the end of the returned JSX, directly before the closing `</div>` of `.prompt-editor`, add:

```tsx
{showPresets && (
  <PresetGalleryDialog onSelect={applyPreset} onClose={() => setShowPresets(false)} />
)}
```

- [ ] **Step 4: Verify it compiles**

Run: `pnpm --filter @playglim/editor-web build`
Expected: exits 0.

- [ ] **Step 5: Commit**

```bash
git add packages/editor-web/src/components/PromptEditor.tsx
git commit -m "feat(editor-web): browse examples opens preset gallery from prompt editor"
```

Note: `PromptEditor.tsx` may carry unrelated pre-existing local modifications; if so, stage carefully (`git add -p`) and report.

---

### Task 6: Generate the real preview images (requires running stack + configured API keys)

**Files:**
- Create (generated): `packages/editor-web/public/preset-previews/<id>.webp` for each preset

This task needs the Docker stack running and an AI provider key configured in the in-app Settings. If either is unavailable, stop and report — do not fake the images.

- [ ] **Step 1: Confirm the stack is up**

Run: `curl -s http://localhost:3001/api/health`
Expected: `{"status":"ok"}`. If connection refused, run `docker compose up -d` and wait for health, or report that the stack cannot be started.

- [ ] **Step 2: Confirm the dev route is live**

Run: `curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3001/api/dev/preset-previews/no-such-preset`
Expected: `404`. If `404` comes with Fastify's default not-found body for the bare path too (test with a real id in the next step), the server may need a restart to pick up `DEV_ROUTES`: `docker compose restart server`.

- [ ] **Step 3: Bulk-generate all previews**

Run: `curl -s -X POST http://localhost:3001/api/dev/preset-previews | python3 -m json.tool`
Expected: JSON with 8 results, all `"status": "ok"`. A 409 means no API key is configured in Settings — report and stop. Individual errors: retry that preset with `curl -s -X POST http://localhost:3001/api/dev/preset-previews/<id>`.

This can take several minutes (8 sequential text + image generations).

- [ ] **Step 4: Verify the files**

Run: `ls -la packages/editor-web/public/preset-previews/`
Expected: 8 `.webp` files, each roughly 20-100 KB.

- [ ] **Step 5: Commit the images**

```bash
git add packages/editor-web/public/preset-previews/
git commit -m "feat(editor-web): bundle generated preset preview images"
```

---

### Task 7: Manual verification in the browser

No files change in this task (fix-ups discovered here become new commits).

- [ ] **Step 1: Open the editor**

Open `http://localhost:5173`, open or create a level.

- [ ] **Step 2: Verify the flow**

- "Browse examples" appears next to the Style label and opens the gallery.
- Gallery shows 8 cards with images, names, and two-line prompt excerpts; 3 columns (2 below 900px width).
- Clicking a card with empty prompts fills Style and Theme immediately and closes the modal.
- Clicking a card when prompts have content shows the confirm; Cancel changes nothing, OK replaces both.
- Reload the page: the preset prompts persisted (server-side save worked).

- [ ] **Step 3: Report**

Report what was checked and any deviations.
