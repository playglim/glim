# Theme Prompt System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Theme (biome) prompt field persisted to Level, restructure the AI prompt processing with XML-tagged inputs and Gemini-optimized system prompt, and merge Process+Generate into a single button.

**Architecture:** New `themePrompt` column on Level, propagated through shared types/DTOs, backend routes, and frontend stores. AI prompt processing rewritten with XML-tagged user messages and a comprehensive system prompt. Frontend merges two buttons into one sequential flow.

**Tech Stack:** Prisma (PostgreSQL), Fastify, React/Zustand, Vercel AI SDK with Google provider

**Spec:** `docs/superpowers/specs/2026-04-09-theme-prompt-system-design.md`

---

## File Structure

**Modified files:**
- `packages/backend/prisma/schema.prisma` — add `themePrompt` column to Level
- `packages/shared/src/types/level.ts` — add `themePrompt` to Level interface
- `packages/shared/src/dto/levels.ts` — add `themePrompt` to Create/Update DTOs
- `packages/shared/src/dto/generate.ts` — add `themePrompt` to ProcessPromptDto
- `packages/backend/src/routes/levels.ts` — accept `themePrompt` in POST/PATCH
- `packages/backend/src/services/ai.service.ts` — rewrite processPrompt with XML tags and new system prompt
- `packages/backend/src/routes/generate.ts` — pass `themePrompt` to processPrompt
- `packages/frontend/src/api/client.ts` — add `themePrompt` to API calls
- `packages/frontend/src/stores/level.store.ts` — add `themePrompt` to updateCurrentLevel
- `packages/frontend/src/stores/generation.store.ts` — merge processPrompt+generateImage, remove fallback, two-phase status
- `packages/frontend/src/components/PromptEditor.tsx` — add Theme textarea, remove Process button, rename Description to Scene

**No new files created.**

---

### Task 1: Database — Add themePrompt to Level

**Files:**
- Modify: `packages/backend/prisma/schema.prisma:11-18`

- [ ] **Step 1: Add themePrompt column to schema**

In `packages/backend/prisma/schema.prisma`, add `themePrompt` after `stylePrompt`:

```prisma
model Level {
  id              String           @id @default(uuid())
  name            String
  stylePrompt     String           @db.Text @default("")
  themePrompt     String           @db.Text @default("")
  createdAt       DateTime         @default(now())
  tiles           Tile[]
  collisionShapes CollisionShape[]
}
```

- [ ] **Step 2: Generate and run migration**

Run:
```bash
cd packages/backend && npx prisma migrate dev --name add-theme-prompt
```

Expected: Migration created and applied. New `themePrompt` column with default `""`.

- [ ] **Step 3: Commit**

```bash
git add packages/backend/prisma/
git commit -m "feat: add themePrompt column to Level model"
```

---

### Task 2: Shared types and DTOs

**Files:**
- Modify: `packages/shared/src/types/level.ts`
- Modify: `packages/shared/src/dto/levels.ts`
- Modify: `packages/shared/src/dto/generate.ts`

- [ ] **Step 1: Add themePrompt to Level interface**

In `packages/shared/src/types/level.ts`:

```typescript
export interface Level {
  id: string;
  name: string;
  stylePrompt: string;
  themePrompt: string;
  createdAt: Date;
}
```

- [ ] **Step 2: Add themePrompt to level DTOs**

In `packages/shared/src/dto/levels.ts`:

```typescript
export interface CreateLevelDto {
  name: string;
  stylePrompt?: string;
  themePrompt?: string;
}

export interface UpdateLevelDto {
  name?: string;
  stylePrompt?: string;
  themePrompt?: string;
}
```

- [ ] **Step 3: Add themePrompt to ProcessPromptDto**

In `packages/shared/src/dto/generate.ts`, update `ProcessPromptDto`:

```typescript
export interface ProcessPromptDto {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
  themePrompt: string;
}
```

- [ ] **Step 4: Build shared package to verify**

Run:
```bash
cd packages/shared && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/types/level.ts packages/shared/src/dto/levels.ts packages/shared/src/dto/generate.ts
git commit -m "feat: add themePrompt to shared types and DTOs"
```

---

### Task 3: Backend — Level routes accept themePrompt

**Files:**
- Modify: `packages/backend/src/routes/levels.ts:10-34`

- [ ] **Step 1: Update POST /api/levels to accept themePrompt**

In `packages/backend/src/routes/levels.ts`, update the POST handler schema and body:

```typescript
app.post('/api/levels', {
  schema: {
    body: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string' },
        stylePrompt: { type: 'string' },
        themePrompt: { type: 'string' },
      },
    },
  },
}, async (request, reply) => {
  const { name, stylePrompt, themePrompt } = request.body as { name: string; stylePrompt?: string; themePrompt?: string };
  const level = await prisma.level.create({
    data: { name, stylePrompt: stylePrompt ?? '', themePrompt: themePrompt ?? '' },
  });
  return reply.status(201).send(level);
});
```

- [ ] **Step 2: Update PATCH /api/levels/:id to accept themePrompt**

In the same file, update the PATCH handler:

```typescript
app.patch('/api/levels/:id', async (request, reply) => {
  const { id } = request.params as { id: string };
  const data = request.body as { name?: string; stylePrompt?: string; themePrompt?: string };
  const level = await prisma.level.update({ where: { id }, data });
  return level;
});
```

- [ ] **Step 3: Verify backend compiles**

Run:
```bash
cd packages/backend && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add packages/backend/src/routes/levels.ts
git commit -m "feat: accept themePrompt in level routes"
```

---

### Task 4: Backend — Rewrite AI prompt processing

**Files:**
- Modify: `packages/backend/src/services/ai.service.ts:9-58`
- Modify: `packages/backend/src/routes/generate.ts:12-30`

- [ ] **Step 1: Update ProcessPromptParams and processPrompt in ai.service.ts**

Replace the `ProcessPromptParams` interface and `processPrompt` method in `packages/backend/src/services/ai.service.ts`:

```typescript
interface ProcessPromptParams {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
  themePrompt: string;
}
```

Replace the entire `processPrompt` method:

```typescript
async processPrompt(params: ProcessPromptParams): Promise<string> {
  const colorDescription = Object.entries(params.colorMap)
    .filter(([, meaning]) => meaning.trim())
    .map(([hex, meaning]) => `${hex} = ${meaning}`)
    .join(', ');

  const userMessage = [
    `<style>${params.stylePrompt}</style>`,
    `<theme>${params.themePrompt}</theme>`,
    `<scene>${params.userDescription}</scene>`,
    colorDescription ? `<sketch-colors>${colorDescription}</sketch-colors>` : '',
  ].filter(Boolean).join('\n');

  const { text } = await generateText({
    model: google(this.textModel),
    system: `You are a prompt engineer specializing in 2D side-scrolling platformer art generation for Google Gemini image model.

INPUT: You receive four XML-tagged sections:
- <style>: The visual art style. This is a high-priority anchor — preserve these exact phrases in your output. Do not rephrase or omit style descriptors unless they conflict or repeat.
- <theme>: The biome/environment. This is a high-priority anchor — preserve the core theme description closely. Only rephrase for flow, never change meaning.
- <scene>: The specific scene to depict. Transform this into vivid visual description.
- <sketch-colors>: Hex-to-meaning mapping for the color-coded sketch image that will be sent alongside the prompt. You MUST include these mappings EXACTLY as provided at the end of your output in the format: "Sketch color meanings: #hex = description, #hex = description". Do NOT alter hex values, do NOT change color descriptions, do NOT omit any color. The image model receives the sketch image and needs this legend to interpret it correctly. If no <sketch-colors> section is provided, skip this part entirely.

OUTPUT RULES:
1. Write a single flat descriptive paragraph — what the scene LOOKS LIKE, not instructions to an AI.
2. Start with the subject/scene, then environment, then style and lighting. This ordering is optimized for Gemini.
3. Preserve <style> and <theme> phrases as closely as possible — they are anchors for visual consistency across multiple generations. Only adapt them if needed for grammatical flow.
4. The <scene> section is where your creativity applies — expand it into specific visual details: materials, textures, depth, lighting direction, color palette.
5. Write in English regardless of input language.
6. Keep under 150 words. Be direct — no filler, no politeness.
7. Avoid repetition — if style already says "warm earth tones", don't add "warm colors" from the scene.
8. Structure the output well — clear, concise, no redundancy.
9. End the descriptive paragraph with: "No text, no watermarks, no extra elements."
10. Then on a new line, append the sketch color meanings exactly as provided.
11. Do NOT mention game mechanics, player actions, or UI elements.`,
    prompt: userMessage,
  });

  return text;
}
```

- [ ] **Step 2: Update /api/generate/prompt route to accept themePrompt**

In `packages/backend/src/routes/generate.ts`, update the `/api/generate/prompt` handler:

```typescript
app.post('/api/generate/prompt', {
  schema: {
    body: {
      type: 'object',
      required: ['userDescription', 'stylePrompt', 'themePrompt'],
      properties: {
        userDescription: { type: 'string' },
        colorMap: { type: 'object' },
        stylePrompt: { type: 'string' },
        themePrompt: { type: 'string' },
      },
    },
  },
}, async (request) => {
  const { userDescription, colorMap, stylePrompt, themePrompt } = request.body as {
    userDescription: string; colorMap: Record<string, string>; stylePrompt: string; themePrompt: string;
  };
  const processedPrompt = await ai.processPrompt({ userDescription, colorMap: colorMap ?? {}, stylePrompt, themePrompt });
  return { processedPrompt };
});
```

- [ ] **Step 3: Verify backend compiles**

Run:
```bash
cd packages/backend && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add packages/backend/src/services/ai.service.ts packages/backend/src/routes/generate.ts
git commit -m "feat: rewrite AI prompt processing with XML tags and themePrompt"
```

---

### Task 5: Frontend — API client and level store

**Files:**
- Modify: `packages/frontend/src/api/client.ts:21-24,47-48`
- Modify: `packages/frontend/src/stores/level.store.ts:4-11`

- [ ] **Step 1: Update api client — level methods**

In `packages/frontend/src/api/client.ts`, update `createLevel` and `updateLevel`:

```typescript
createLevel: (data: { name: string; stylePrompt?: string; themePrompt?: string }) =>
  request<any>('/levels', { method: 'POST', body: JSON.stringify(data) }),
updateLevel: (id: string, data: { name?: string; stylePrompt?: string; themePrompt?: string }) =>
  request<any>(`/levels/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
```

- [ ] **Step 2: Update api client — processPrompt**

In the same file, update `processPrompt`:

```typescript
processPrompt: (data: { userDescription: string; colorMap: Record<string, string>; stylePrompt: string; themePrompt: string }) =>
  request<{ processedPrompt: string }>('/generate/prompt', { method: 'POST', body: JSON.stringify(data) }),
```

- [ ] **Step 3: Update level store**

In `packages/frontend/src/stores/level.store.ts`, update `updateCurrentLevel` type:

```typescript
interface LevelState {
  levels: any[];
  currentLevel: any | null;
  loadLevels: () => Promise<void>;
  selectLevel: (level: any) => void;
  createLevel: (name: string, stylePrompt?: string) => Promise<void>;
  updateCurrentLevel: (data: { name?: string; stylePrompt?: string; themePrompt?: string }) => void;
}
```

- [ ] **Step 4: Verify frontend compiles**

Run:
```bash
cd packages/frontend && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add packages/frontend/src/api/client.ts packages/frontend/src/stores/level.store.ts
git commit -m "feat: add themePrompt to frontend API client and level store"
```

---

### Task 6: Frontend — Generation store (merge process+generate, remove fallback)

**Files:**
- Modify: `packages/frontend/src/stores/generation.store.ts`

- [ ] **Step 1: Rewrite generation store**

Replace the entire content of `packages/frontend/src/stores/generation.store.ts`:

```typescript
import { create } from 'zustand';
import { api } from '../api/client.js';
import type { OutputSizeKey } from '@embers/shared';
import { OUTPUT_SIZES } from '@embers/shared';

type GenerationPhase = 'idle' | 'processing-prompt' | 'generating-image';

interface GenerationState {
  userDescription: string;
  processedPrompt: string;
  phase: GenerationPhase;
  outputSize: OutputSizeKey;
  colorMap: Record<string, string>;

  setUserDescription: (desc: string) => void;
  setOutputSize: (size: OutputSizeKey) => void;
  setColorDescription: (hex: string, description: string) => void;
  generateImage: (params: {
    levelId: string; x: number; y: number; width: number; height: number;
    sketchImage?: string; stylePrompt: string; themePrompt: string;
  }) => Promise<{ tileId: string; imageUrl: string }>;
}

export const useGenerationStore = create<GenerationState>()((set, get) => ({
  userDescription: '', processedPrompt: '',
  phase: 'idle' as GenerationPhase,
  outputSize: '16:9' as OutputSizeKey,
  colorMap: {} as Record<string, string>,

  setUserDescription: (userDescription) => set({ userDescription }),
  setOutputSize: (outputSize) => set({ outputSize }),
  setColorDescription: (hex, description) => set((state) => ({
    colorMap: { ...state.colorMap, [hex]: description },
  })),

  generateImage: async (params) => {
    try {
      // Phase 1: Process prompt via AI
      set({ phase: 'processing-prompt' });
      const { userDescription, colorMap, outputSize } = get();
      const { processedPrompt } = await api.processPrompt({
        userDescription,
        colorMap,
        stylePrompt: params.stylePrompt,
        themePrompt: params.themePrompt,
      });
      set({ processedPrompt });

      // Phase 2: Generate image
      set({ phase: 'generating-image' });
      const size = OUTPUT_SIZES[outputSize];
      const result = await api.generateImage({
        levelId: params.levelId,
        x: params.x, y: params.y,
        width: params.width, height: params.height,
        sketchImage: params.sketchImage,
        prompt: processedPrompt,
        outputSize: size.geminiAspect,
      });
      return result;
    } finally {
      set({ phase: 'idle' });
    }
  },
}));
```

- [ ] **Step 2: Verify frontend compiles**

Run:
```bash
cd packages/frontend && npx tsc --noEmit
```

Expected: May show errors in PromptEditor (references to removed `processPrompt`, `setProcessedPrompt`, `isProcessingPrompt`, `isGeneratingImage`). These are fixed in Task 7.

- [ ] **Step 3: Commit**

```bash
git add packages/frontend/src/stores/generation.store.ts
git commit -m "feat: merge process+generate into single flow with two-phase status"
```

---

### Task 7: Frontend — PromptEditor UI

**Files:**
- Modify: `packages/frontend/src/components/PromptEditor.tsx`

- [ ] **Step 1: Rewrite PromptEditor component**

Replace the entire content of `packages/frontend/src/components/PromptEditor.tsx`:

```tsx
import { useRef, useState } from 'react';
import { useGenerationStore } from '../stores/generation.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { useEditorStore } from '../stores/editor.store.js';
import { api } from '../api/client.js';
import { SKETCH_COLORS, OUTPUT_SIZES } from '@embers/shared';

export function PromptEditor() {
  const currentLevel = useLevelStore((s) => s.currentLevel);
  const updateCurrentLevel = useLevelStore((s) => s.updateCurrentLevel);
  const userDescription = useGenerationStore((s) => s.userDescription);
  const setUserDescription = useGenerationStore((s) => s.setUserDescription);
  const processedPrompt = useGenerationStore((s) => s.processedPrompt);
  const phase = useGenerationStore((s) => s.phase);
  const generateImage = useGenerationStore((s) => s.generateImage);
  const selectedArea = useEditorStore((s) => s.selectedArea);
  const colorMap = useGenerationStore((s) => s.colorMap);
  const setColorDescription = useGenerationStore((s) => s.setColorDescription);

  const styleDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const themeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleStyleChange = (value: string) => {
    if (!currentLevel) return;
    updateCurrentLevel({ stylePrompt: value });
    if (styleDebounceRef.current) clearTimeout(styleDebounceRef.current);
    styleDebounceRef.current = setTimeout(() => {
      api.updateLevel(currentLevel.id, { stylePrompt: value });
    }, 1000);
  };

  const handleThemeChange = (value: string) => {
    if (!currentLevel) return;
    updateCurrentLevel({ themePrompt: value });
    if (themeDebounceRef.current) clearTimeout(themeDebounceRef.current);
    themeDebounceRef.current = setTimeout(() => {
      api.updateLevel(currentLevel.id, { themePrompt: value });
    }, 1000);
  };

  const refreshTiles = useEditorStore((s) => s.refreshTiles);
  const exportSketch = useEditorStore((s) => s.exportSketch);
  const clearSketch = useEditorStore((s) => s.clearSketch);
  const outputSize = useGenerationStore((s) => s.outputSize);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  const handlePreview = async () => {
    if (!selectedArea || !currentLevel) return;
    setIsLoadingPreview(true);
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const sketchImage = await exportSketch();
      const url = await api.generatePreview({
        levelId: currentLevel.id,
        x: selectedArea.x, y: selectedArea.y,
        width: Math.round(selectedArea.width), height: Math.round(selectedArea.height),
        sketchImage,
      });
      setPreviewUrl(url);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleGenerate = async () => {
    if (!selectedArea || !currentLevel) return;
    const sketchImage = await exportSketch();
    await generateImage({
      levelId: currentLevel.id,
      x: selectedArea.x, y: selectedArea.y,
      width: Math.round(selectedArea.width), height: Math.round(selectedArea.height),
      sketchImage,
      stylePrompt: currentLevel.stylePrompt ?? '',
      themePrompt: currentLevel.themePrompt ?? '',
    });
    clearSketch();
    refreshTiles();
  };

  const isBusy = phase !== 'idle';
  const generateLabel = phase === 'processing-prompt' ? 'Processing prompt...'
    : phase === 'generating-image' ? 'Generating image...'
    : '🚀 Generate image';

  if (!currentLevel) return null;

  return (
    <div className="prompt-editor">
      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#3b7ddd' }}>Style</label>
        <textarea className="prompt-textarea" value={currentLevel.stylePrompt ?? ''}
          onChange={(e) => handleStyleChange(e.target.value)}
          placeholder="Describe the visual style..." rows={3} />
      </div>

      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#10b981' }}>Theme</label>
        <textarea className="prompt-textarea" value={currentLevel.themePrompt ?? ''}
          onChange={(e) => handleThemeChange(e.target.value)}
          placeholder="Describe the biome / environment..." rows={3} />
      </div>

      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#06b6d4' }}>Scene</label>
        <textarea className="prompt-textarea" value={userDescription}
          onChange={(e) => setUserDescription(e.target.value)}
          placeholder="Describe the specific scene to generate..." rows={4} />
      </div>

      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#a78bfa' }}>Sketch Color Meanings</label>
        {SKETCH_COLORS.map((c) => (
          <div key={c.hex} className="color-map-row">
            <span className="color-map-swatch" style={{ background: c.hex }} />
            <span className="color-map-hex">{c.hex}</span>
            <input className="color-map-input" value={colorMap[c.hex] ?? ''}
              onChange={(e) => setColorDescription(c.hex, e.target.value)}
              placeholder={c.label} />
          </div>
        ))}
      </div>

      <button className="prompt-btn generate-btn" onClick={handleGenerate}
        disabled={!userDescription || !selectedArea || isBusy || !currentLevel}>
        {generateLabel}
      </button>

      {processedPrompt && (
        <div className="prompt-section">
          <label className="prompt-label" style={{ color: '#f59e0b' }}>Processed prompt</label>
          <textarea className="prompt-textarea" value={processedPrompt} readOnly rows={4}
            style={{ color: '#8a96a3', fontSize: '11px' }} />
        </div>
      )}

      <button className="prompt-btn preview-btn" onClick={handlePreview}
        disabled={!selectedArea || !currentLevel || isLoadingPreview || isBusy}>
        {isLoadingPreview ? 'Loading...' : 'Preview input image'}
      </button>

      {previewUrl && (
        <div className="prompt-section">
          <label className="prompt-label" style={{ color: '#8b5cf6' }}>Input image (sent to AI)</label>
          <img src={previewUrl} alt="Preview" className="preview-image" />
        </div>
      )}

      {!selectedArea && <p className="prompt-hint">Select an area on the canvas first (⬒ tool)</p>}
    </div>
  );
}
```

Key changes from current version:
- Added Theme textarea with debounce save (same pattern as Style)
- Renamed "Your description" to "Scene"
- Removed "Process prompt" button
- Removed "Preview final prompt" button and related state (`finalPromptPreview`, `handlePreviewPrompt`, `buildPrompt`)
- Removed `setProcessedPrompt` and `isProcessingPrompt`/`isGeneratingImage` — replaced with `phase`
- Generate button shows two-phase status
- processedPrompt textarea is now readonly
- `handleGenerate` passes `themePrompt` to store
- Reduced Style/Theme rows to 3 (they're short, rarely changed)

- [ ] **Step 2: Verify frontend compiles**

Run:
```bash
cd packages/frontend && npx tsc --noEmit
```

Expected: No errors.

- [ ] **Step 3: Manual smoke test**

Start the app and verify:
1. Theme textarea appears between Style and Scene
2. Typing in Theme saves to DB after 1s debounce
3. Clicking "Generate image" shows "Processing prompt..." then "Generating image..."
4. processedPrompt appears readonly after generation
5. Switching levels loads the saved themePrompt

- [ ] **Step 4: Commit**

```bash
git add packages/frontend/src/components/PromptEditor.tsx
git commit -m "feat: add Theme field to UI, merge process+generate into single button"
```
