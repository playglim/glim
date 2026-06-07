# Scene Mode (Playable vs Decoration) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an explicit "Playable scene / Decoration" toggle to the prompt editor; in playable mode the prompt-processing LLM enforces readable walkable structure in the generated scene.

**Architecture:** A `SceneMode` type flows from a segmented toggle in the web editor through `/api/generate/prompt` into the per-provider prompt-engineering rules, which become a `buildPromptRules(sceneMode)` function. Playable mode inserts one extra output rule; decoration mode produces exactly today's rules. Hard cutover: `sceneMode` is required everywhere, no defaults on the server.

**Tech Stack:** TypeScript monorepo (pnpm workspaces), Fastify + JSON schema validation, Vitest, React + Zustand.

**Spec:** `docs/superpowers/specs/2026-06-07-scene-mode-design.md`

**Working directory:** repo root. Work directly on `main` (user preference, no feature branches). No emoji anywhere, including commit messages.

---

### Task 1: SceneMode type in shared package

**Files:**
- Create: `packages/shared/src/constants/scene-modes.ts`
- Modify: `packages/shared/src/index.ts`
- Modify: `packages/shared/src/dto/generate.ts`

- [ ] **Step 1: Create the constant module**

Create `packages/shared/src/constants/scene-modes.ts`:

```typescript
export const SCENE_MODES = ['playable', 'decoration'] as const;
export type SceneMode = (typeof SCENE_MODES)[number];
```

- [ ] **Step 2: Export from the package root**

In `packages/shared/src/index.ts`, after the line
`export type { PromptPreset } from './constants/prompt-presets.js';` add:

```typescript
export { SCENE_MODES } from './constants/scene-modes.js';
export type { SceneMode } from './constants/scene-modes.js';
```

- [ ] **Step 3: Add sceneMode to the DTO**

In `packages/shared/src/dto/generate.ts`, add the import at the top and the field to `ProcessPromptDto`:

```typescript
import type { SceneMode } from '../constants/scene-modes.js';

export interface ProcessPromptDto {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
  themePrompt: string;
  sceneMode: SceneMode;
}
```

(Keep the rest of the file unchanged.)

- [ ] **Step 4: Build shared to verify**

Run: `pnpm --filter @playglim/shared build`
Expected: exits 0, no type errors.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/constants/scene-modes.ts packages/shared/src/index.ts packages/shared/src/dto/generate.ts
git commit -m "feat(shared): SceneMode type for playable vs decoration generation"
```

---

### Task 2: buildPromptRules(sceneMode) in both providers

**Files:**
- Test: `packages/server/tests/ai/prompt-rules.test.ts` (new)
- Modify: `packages/server/src/ai/providers/gemini/prompt-rules.ts` (full rewrite)
- Modify: `packages/server/src/ai/providers/openai/prompt-rules.ts` (full rewrite)
- Modify: `packages/server/src/ai/providers/gemini/image-provider.ts:4,15-16`
- Modify: `packages/server/src/ai/providers/openai/image-provider.ts:5,32-33`
- Modify: `packages/server/src/ai/types.ts`
- Modify: `packages/server/src/ai/service.ts`

- [ ] **Step 1: Write the failing tests**

Create `packages/server/tests/ai/prompt-rules.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { buildPromptRules as buildGeminiRules } from '../../src/ai/providers/gemini/prompt-rules.js';
import { buildPromptRules as buildOpenaiRules } from '../../src/ai/providers/openai/prompt-rules.js';

const builders = [
  ['gemini', buildGeminiRules],
  ['openai', buildOpenaiRules],
] as const;

describe.each(builders)('%s buildPromptRules', (_name, build) => {
  it('playable mode includes the traversable-structure rule', () => {
    const rules = build('playable');
    expect(rules).toContain('traversable side-scrolling environment');
    expect(rules).toContain('solid surfaces');
  });

  it('decoration mode omits the traversable-structure rule', () => {
    const rules = build('decoration');
    expect(rules).not.toContain('traversable side-scrolling environment');
    expect(rules).not.toContain('solid surfaces');
  });

  it('both modes keep the no-game-mechanics rule and sequential numbering', () => {
    for (const mode of ['playable', 'decoration'] as const) {
      const rules = build(mode);
      expect(rules).toMatch(/Do NOT mention game mechanics/);
      const numbers = [...rules.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
      expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    }
  });

  it('decoration mode keeps the original rule count, playable adds exactly one', () => {
    const decoration = [...build('decoration').matchAll(/^(\d+)\. /gm)].length;
    const playable = [...build('playable').matchAll(/^(\d+)\. /gm)].length;
    expect(playable).toBe(decoration + 1);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @playglim/server exec vitest run tests/ai/prompt-rules.test.ts`
Expected: FAIL — `buildPromptRules` is not exported (modules export consts today).

- [ ] **Step 3: Rewrite the Gemini prompt rules**

Replace the entire content of `packages/server/src/ai/providers/gemini/prompt-rules.ts` with:

```typescript
import type { SceneMode } from '@playglim/shared';

const HEADER = `You are a prompt engineer specializing in 2D side-scrolling platformer art generation for Google Gemini image model.

INPUT: You receive four XML-tagged sections:
- <style>: The visual art style. This is a high-priority anchor — preserve these exact phrases in your output. Do not rephrase or omit style descriptors unless they conflict or repeat.
- <theme>: The biome/environment. This is a high-priority anchor — preserve the core theme description closely. Only rephrase for flow, never change meaning.
- <scene>: The specific scene to depict. Transform this into vivid visual description.
- <sketch-colors>: Hex-to-meaning mapping for the color-coded sketch image that will be sent alongside the prompt. You MUST include these mappings EXACTLY as provided at the end of your output in the format: "Sketch color meanings: #hex = description, #hex = description". Do NOT alter hex values, do NOT change color descriptions, do NOT omit any color. The image model receives the sketch image and needs this legend to interpret it correctly. If no <sketch-colors> section is provided, skip this part entirely.`;

const RULES = [
  'Write a single flat descriptive paragraph — what the scene LOOKS LIKE, not instructions to an AI.',
  'Start with the subject/scene, then environment, then style and lighting. This ordering is optimized for Gemini.',
  'Preserve <style> and <theme> phrases as closely as possible — they are anchors for visual consistency across multiple generations. Only adapt them if needed for grammatical flow.',
  'The <scene> section is where your creativity applies — expand it into specific visual details: materials, textures, depth, lighting direction, color palette.',
  'Write in English regardless of input language.',
  'Keep under 150 words. Be direct — no filler, no politeness.',
  `Avoid repetition — if style already says "warm earth tones", don't add "warm colors" from the scene.`,
  'Structure the output well — clear, concise, no redundancy.',
  'End the descriptive paragraph with: "No text, no watermarks, no extra elements."',
  'Then on a new line, append the sketch color meanings exactly as provided.',
  'Do NOT mention game mechanics, player actions, or UI elements.',
];

const PLAYABLE_RULE =
  'The scene is a traversable side-scrolling environment. It MUST include clearly readable solid surfaces — ground, ledges, rock shelves, walkways, or floating platforms — depicted as physical parts of the scenery, visually distinct from the background. If the <scene> lacks them, add fitting ones that match the theme. Describe them as scenery, never as game mechanics.';

export function buildPromptRules(sceneMode: SceneMode): string {
  const rules = [...RULES];
  if (sceneMode === 'playable') rules.splice(4, 0, PLAYABLE_RULE);
  return `${HEADER}\n\nOUTPUT RULES:\n${rules.map((rule, i) => `${i + 1}. ${rule}`).join('\n')}`;
}
```

Note: the HEADER and RULES strings must reproduce the current file text exactly (decoration output stays byte-identical to today's rules). The playable rule is inserted at index 4, right after the scene-creativity rule.

- [ ] **Step 4: Rewrite the OpenAI prompt rules**

Replace the entire content of `packages/server/src/ai/providers/openai/prompt-rules.ts` with:

```typescript
import type { SceneMode } from '@playglim/shared';

const HEADER = `You are a prompt engineer specializing in 2D side-scrolling platformer art generation for the OpenAI gpt-image-2 model.

INPUT: You receive four XML-tagged sections:
- <style>: The visual art style — a high-priority anchor. Preserve these phrases verbatim in your output; do not rephrase or drop descriptors.
- <theme>: The biome/environment — a high-priority anchor. Preserve the core theme meaning; adjust only for grammatical flow.
- <scene>: The specific scene to depict. Expand this into concrete visual detail.
- <sketch-colors>: Hex-to-meaning mapping for the color-coded sketch image that accompanies the prompt. You MUST reproduce these mappings EXACTLY at the end of your output in the format: "Sketch color meanings: #hex = description, #hex = description". Do NOT alter hex values, change descriptions, or omit any color. If no <sketch-colors> section is provided, omit this line entirely.`;

const RULES = [
  'Write one dense descriptive paragraph describing what the scene LOOKS LIKE — not instructions to the model.',
  "Order: subject and scene first, then environment and spatial layout, then materials and textures, then lighting and color palette, then style descriptors last. This ordering works best with gpt-image-2's planning stage.",
  'Be explicit about spatial relationships (foreground/midground/background, left/right) — gpt-image-2 rewards precise composition.',
  'Preserve <style> and <theme> phrases verbatim as visual anchors for cross-tile consistency.',
  'Write in English regardless of input language.',
  'Keep under 160 words. No filler, no politeness, no meta language ("a picture of", "an image showing").',
  'No repetition — if style already mentions a color or mood, do not restate it from the scene.',
  'End the descriptive paragraph with: "No text, no watermarks, no extra elements."',
  'On a new line, append the sketch color meanings exactly as provided (if any).',
  'Do NOT mention game mechanics, player actions, UI, HUD, or controls.',
];

const PLAYABLE_RULE =
  'The scene is a traversable side-scrolling environment. It MUST include clearly readable solid surfaces — ground, ledges, rock shelves, walkways, or floating platforms — depicted as physical parts of the scenery, visually distinct from the background and placed with precise spatial composition. If the <scene> lacks them, add fitting ones that match the theme. Describe them as scenery, never as game mechanics.';

export function buildPromptRules(sceneMode: SceneMode): string {
  const rules = [...RULES];
  if (sceneMode === 'playable') rules.splice(4, 0, PLAYABLE_RULE);
  return `${HEADER}\n\nOUTPUT RULES:\n${rules.map((rule, i) => `${i + 1}. ${rule}`).join('\n')}`;
}
```

- [ ] **Step 5: Update the ImageProvider interface and ProcessPromptParams**

In `packages/server/src/ai/types.ts`:

Add to the imports at the top:

```typescript
import type { OutputSizeKey, SceneMode } from '@playglim/shared';
```

(replaces the existing `import type { OutputSizeKey } from '@playglim/shared';`)

Add `sceneMode` to `ProcessPromptParams`:

```typescript
export interface ProcessPromptParams {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
  themePrompt: string;
  sceneMode: SceneMode;
}
```

Change the `ImageProvider` interface method:

```typescript
export interface ImageProvider {
  generateImage(params: GenerateImageParams): Promise<Buffer>;
  getPromptEngineeringRules(sceneMode: SceneMode): string;
}
```

- [ ] **Step 6: Update both image providers**

In `packages/server/src/ai/providers/gemini/image-provider.ts`:
- Replace the import `import { GEMINI_PROMPT_ENGINEERING_RULES } from './prompt-rules.js';` with `import { buildPromptRules } from './prompt-rules.js';`
- Add `import type { SceneMode } from '@playglim/shared';` (or extend the existing `@playglim/shared` type import if one exists in that file).
- Replace the method:

```typescript
  getPromptEngineeringRules(sceneMode: SceneMode): string {
    return buildPromptRules(sceneMode);
  }
```

In `packages/server/src/ai/providers/openai/image-provider.ts`: same change with `OPENAI_PROMPT_ENGINEERING_RULES` replaced by `buildPromptRules` and the same method body.

- [ ] **Step 7: Pass the mode through AIService**

In `packages/server/src/ai/service.ts`, change `processPrompt`:

```typescript
  async processPrompt(params: ProcessPromptParams): Promise<string> {
    return this.textProvider.generateText({
      system: this.imageProvider.getPromptEngineeringRules(params.sceneMode),
      user: buildUserMessage(params),
    });
  }
```

- [ ] **Step 8: Run the new tests and the server type check**

Run: `pnpm --filter @playglim/server exec vitest run tests/ai/prompt-rules.test.ts`
Expected: PASS (all tests).

Run: `pnpm --filter @playglim/server exec tsc --noEmit`
Expected: exits 0. If the route file `src/routes/generate.ts` now fails because `processPrompt` requires `sceneMode` — that is expected only if Task 3 has not run yet; in that case add the route change from Task 3 Step 3 here or coordinate ordering (Task 3 immediately follows). Prefer running Task 3 before declaring this task complete if the type check fails.

- [ ] **Step 9: Commit**

```bash
git add packages/server/src/ai packages/server/tests/ai/prompt-rules.test.ts
git commit -m "feat(server): scene-mode-aware prompt engineering rules"
```

Note: if Step 8's type check requires the Task 3 route change to pass, do Task 2 and Task 3 in one commit instead, with the Task 3 commit message.

---

### Task 3: Require sceneMode on /api/generate/prompt

**Files:**
- Test: `packages/server/tests/routes/generate.test.ts`
- Modify: `packages/server/src/routes/generate.ts:17-37`

- [ ] **Step 1: Update existing payloads and add failing tests**

In `packages/server/tests/routes/generate.test.ts`, the two existing `/api/generate/prompt` tests send payloads without `sceneMode`; add `sceneMode: 'playable'` to both payloads so they keep testing the ProvidersNotConfigured path, e.g.:

```typescript
      payload: {
        userDescription: 'a cave',
        colorMap: {},
        stylePrompt: 'pixel art',
        themePrompt: 'dungeon',
        sceneMode: 'playable',
      },
```

Then add a new describe block at the end of the file (it builds its own Fastify app with a stub factory, so it does not interfere with the existing one):

```typescript
describe('generate prompt — sceneMode', () => {
  let app: FastifyInstance;
  let prisma: PrismaClient;
  let received: Record<string, unknown> | null;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    prisma = new PrismaClient();
    const { generateRoutes } = await import('../../src/routes/generate.js');
    const { StorageService } = await import('../../src/services/storage.service.js');
    const { ImageComposerService } = await import('../../src/services/image-composer.service.js');

    received = null;
    app = Fastify();
    app.decorate('prisma', prisma);
    app.decorate('aiFactory', {
      create: async () => ({
        processPrompt: async (params: Record<string, unknown>) => {
          received = params;
          return 'processed';
        },
      }),
    } as never);
    app.decorate('storage', new StorageService({
      endPoint: 'localhost', port: 9000,
      accessKey: 'minioadmin', secretKey: 'minioadmin', bucket: 'test-bucket',
    }));
    app.decorate('imageComposer', new ImageComposerService());
    await app.register(generateRoutes);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('returns 400 when sceneMode is missing', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate/prompt',
      payload: { userDescription: 'a cave', colorMap: {}, stylePrompt: 'p', themePrompt: 't' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('returns 400 when sceneMode is invalid', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate/prompt',
      payload: {
        userDescription: 'a cave', colorMap: {},
        stylePrompt: 'p', themePrompt: 't', sceneMode: 'cinematic',
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it('forwards sceneMode to the AI service', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate/prompt',
      payload: {
        userDescription: 'a cave', colorMap: {},
        stylePrompt: 'p', themePrompt: 't', sceneMode: 'decoration',
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ processedPrompt: 'processed' });
    expect(received).toMatchObject({ sceneMode: 'decoration' });
  });
});
```

- [ ] **Step 2: Run tests to verify the new ones fail**

Run: `pnpm --filter @playglim/server exec vitest run tests/routes/generate.test.ts`
Expected: the two 400 tests FAIL (route accepts the payload today, schema does not require sceneMode); the forward test may also fail.

- [ ] **Step 3: Update the route**

In `packages/server/src/routes/generate.ts`, update the `/api/generate/prompt` handler:

```typescript
  app.post('/api/generate/prompt', {
    schema: {
      body: {
        type: 'object',
        required: ['userDescription', 'stylePrompt', 'themePrompt', 'sceneMode'],
        properties: {
          userDescription: { type: 'string' },
          colorMap: { type: 'object' },
          stylePrompt: { type: 'string' },
          themePrompt: { type: 'string' },
          sceneMode: { type: 'string', enum: ['playable', 'decoration'] },
        },
      },
    },
  }, async (request) => {
    const { userDescription, colorMap, stylePrompt, themePrompt, sceneMode } = request.body as {
      userDescription: string; colorMap: Record<string, string>;
      stylePrompt: string; themePrompt: string; sceneMode: SceneMode;
    };
    const ai = await app.aiFactory.create();
    const processedPrompt = await ai.processPrompt({ userDescription, colorMap: colorMap ?? {}, stylePrompt, themePrompt, sceneMode });
    return { processedPrompt };
  });
```

Add `SceneMode` to the existing `@playglim/shared` type import at the top of the file:

```typescript
import type { OutputSizeKey, SceneMode } from '@playglim/shared';
```

- [ ] **Step 4: Run the full server test suite and type check**

Run: `pnpm --filter @playglim/server exec vitest run`
Expected: PASS (all files).

Run: `pnpm --filter @playglim/server exec tsc --noEmit`
Expected: exits 0.

- [ ] **Step 5: Commit**

```bash
git add packages/server/src/routes/generate.ts packages/server/tests/routes/generate.test.ts
git commit -m "feat(server): require sceneMode on prompt processing route"
```

---

### Task 4: Editor toggle, store, and API client

**Files:**
- Modify: `packages/editor-web/src/stores/generation.store.ts`
- Modify: `packages/editor-web/src/api/client.ts:78-79`
- Modify: `packages/editor-web/src/components/PromptEditor.tsx:151-156`
- Modify: `packages/editor-web/src/App.css`

There is no editor-web test infrastructure; verification is the type check and build.

- [ ] **Step 1: Add sceneMode to the generation store**

In `packages/editor-web/src/stores/generation.store.ts`:

Extend the shared import:

```typescript
import type { OutputSizeKey, RegionScaleKey, SceneMode } from '@playglim/shared';
```

Add to `GenerationState` (after `colorMap`):

```typescript
  sceneMode: SceneMode;
```

and after `setColorDescription`:

```typescript
  setSceneMode: (mode: SceneMode) => void;
```

Add to the store implementation (initial value after `colorMap: {} as Record<string, string>,`):

```typescript
  sceneMode: 'playable' as SceneMode,
```

and after `setColorDescription`:

```typescript
  setSceneMode: (sceneMode) => set({ sceneMode }),
```

In `generateImage`, include the mode in phase 1:

```typescript
      const { userDescription, colorMap, outputSize, sceneMode } = get();
      const { processedPrompt } = await api.processPrompt({
        userDescription,
        colorMap,
        stylePrompt: params.stylePrompt,
        themePrompt: params.themePrompt,
        sceneMode,
      });
```

- [ ] **Step 2: Update the API client**

In `packages/editor-web/src/api/client.ts`, add the type import at the top:

```typescript
import type { SceneMode } from '@playglim/shared';
```

and change `processPrompt`:

```typescript
  processPrompt: (data: {
    userDescription: string; colorMap: Record<string, string>;
    stylePrompt: string; themePrompt: string; sceneMode: SceneMode;
  }) =>
    request<{ processedPrompt: string }>('/generate/prompt', { method: 'POST', body: JSON.stringify(data) }),
```

- [ ] **Step 3: Add the toggle to PromptEditor**

In `packages/editor-web/src/components/PromptEditor.tsx`:

Add store selectors next to the existing generation-store selectors (after `setColorDescription`):

```typescript
  const sceneMode = useGenerationStore((s) => s.sceneMode);
  const setSceneMode = useGenerationStore((s) => s.setSceneMode);
```

Replace the Scene section (currently lines 151-156):

```tsx
      <div className="prompt-section">
        <div className="prompt-label-row">
          <label className="prompt-label">Scene</label>
          <div className="scene-mode-buttons">
            <button type="button"
              className={`ratio-btn ${sceneMode === 'playable' ? 'active' : ''}`}
              onClick={() => setSceneMode('playable')}>
              Playable scene
            </button>
            <button type="button"
              className={`ratio-btn ${sceneMode === 'decoration' ? 'active' : ''}`}
              onClick={() => setSceneMode('decoration')}>
              Decoration
            </button>
          </div>
        </div>
        {sceneMode === 'decoration' && (
          <p className="scene-mode-hint">Generates visual content without enforcing walkable surfaces.</p>
        )}
        <textarea className="prompt-textarea" value={userDescription}
          onChange={(e) => setUserDescription(e.target.value)}
          placeholder="Describe the specific scene to generate..." rows={4} />
      </div>
```

- [ ] **Step 4: Add the two CSS classes**

In `packages/editor-web/src/App.css`, next to the `.ratio-buttons` block (around line 393), add:

```css
.scene-mode-buttons { display: flex; gap: var(--space-sm); }
.scene-mode-hint { font-size: 11px; color: var(--text-tertiary); margin: 0 0 var(--space-sm); }
```

- [ ] **Step 5: Type check and build**

Run: `pnpm --filter @playglim/editor-web exec tsc --noEmit`
Expected: exits 0.

Run: `pnpm --filter @playglim/editor-web build`
Expected: build succeeds.

- [ ] **Step 6: Commit**

```bash
git add packages/editor-web/src/stores/generation.store.ts packages/editor-web/src/api/client.ts packages/editor-web/src/components/PromptEditor.tsx packages/editor-web/src/App.css
git commit -m "feat(editor-web): playable scene vs decoration toggle in prompt editor"
```

---

### Final verification (after all tasks)

- [ ] Run: `pnpm --filter @playglim/shared build && pnpm --filter @playglim/server exec vitest run && pnpm --filter @playglim/server exec tsc --noEmit && pnpm --filter @playglim/editor-web build`
- [ ] Expected: everything green. Confirm `git log --oneline -5` shows the task commits on `main`.
