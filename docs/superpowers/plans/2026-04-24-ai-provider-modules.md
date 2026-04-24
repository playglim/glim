# AI Provider Modules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract Gemini integration into a self-contained backend module, add OpenAI `gpt-image-2` as a second module, and introduce a Settings UI that stores AES-256-GCM-encrypted credentials in Postgres. No `.env`-to-DB migration — hard cutover per spec.

**Architecture:** New `packages/backend/src/ai/` directory holds typed provider interfaces, a registry, a façade `AIService`, an `AiFactory` with 60 s cache, and per-provider sub-directories (`providers/gemini/`, `providers/openai/`). Two Prisma tables store encrypted credentials and active-provider selection. A frontend Settings modal (⚙️ in topbar) manages both. `AspectRatioSelector` dynamically narrows its options to the active image provider's `supportedOutputSizes`.

**Tech Stack:** TypeScript, Fastify, Prisma (Postgres), Vitest, Vercel AI SDK v6 (`ai` + `@ai-sdk/google` + new `@ai-sdk/openai`), React + Zustand.

**Reference spec:** `docs/superpowers/specs/2026-04-24-ai-provider-modules-design.md`

---

## Preamble for implementers

- All backend tests run against `embers_test` Postgres (auto-created by `tests/global-setup.ts` inside Docker container `embers-of-life-postgres-1`). `pnpm --filter @embers/backend test` runs the suite. **Docker compose must be running** (`docker-compose up -d postgres`) before tests.
- Generate the master key locally once: `openssl rand -base64 32` and put it into your `.env` as `SETTINGS_ENCRYPTION_KEY=<value>` **before running tests**. Without it, the backend refuses to start.
- Prisma generated client lives at `src/generated/prisma/` (configured in `schema.prisma`). After schema changes: `npx prisma migrate dev --name <slug>` from `packages/backend/`.
- Commit after every task.

---

## Task 1: Add `SETTINGS_ENCRYPTION_KEY` to env and config

**Files:**
- Modify: `.env.example`
- Modify: `packages/backend/src/config.ts`
- Create: `packages/backend/tests/config.test.ts`

- [ ] **Step 1: Update `.env.example`** — remove AI-related vars, add the master key placeholder and helper comment.

Replace the current content with:

```
# PostgreSQL
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/embers

# MinIO
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=embers-tiles

# AI provider credentials and model selection are managed in the Settings UI
# and encrypted at rest in Postgres. This master key protects them.
# Generate once with: openssl rand -base64 32
# NOTE: Losing or changing this key invalidates all stored API keys.
SETTINGS_ENCRYPTION_KEY=
```

- [ ] **Step 2: Write a failing test for `config.ts`**

Create `packages/backend/tests/config.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';

describe('loadConfig', () => {
  let prev: string | undefined;

  beforeEach(() => {
    prev = process.env.SETTINGS_ENCRYPTION_KEY;
  });

  afterEach(() => {
    if (prev === undefined) delete process.env.SETTINGS_ENCRYPTION_KEY;
    else process.env.SETTINGS_ENCRYPTION_KEY = prev;
  });

  it('throws when SETTINGS_ENCRYPTION_KEY is missing', async () => {
    delete process.env.SETTINGS_ENCRYPTION_KEY;
    const { loadConfig } = await import('../src/config.js');
    expect(() => loadConfig()).toThrow(/SETTINGS_ENCRYPTION_KEY/);
  });

  it('throws when SETTINGS_ENCRYPTION_KEY is not 32 bytes base64', async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = 'too-short';
    const { loadConfig } = await import('../src/config.js');
    expect(() => loadConfig()).toThrow(/32 bytes/);
  });

  it('returns config when key is valid 32-byte base64', async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    const { loadConfig } = await import('../src/config.js');
    const cfg = loadConfig();
    expect(cfg.settingsEncryptionKey).toBeInstanceOf(Buffer);
    expect(cfg.settingsEncryptionKey.length).toBe(32);
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

```
pnpm --filter @embers/backend test tests/config.test.ts
```

Expected: FAIL — `loadConfig` does not exist yet and current `config.ts` still exports a bare `config` object.

- [ ] **Step 4: Rewrite `packages/backend/src/config.ts`**

```ts
import 'dotenv/config';

export interface AppConfig {
  port: number;
  database: { url: string };
  minio: {
    endPoint: string;
    port: number;
    accessKey: string;
    secretKey: string;
    bucket: string;
  };
  settingsEncryptionKey: Buffer;
}

export function loadConfig(): AppConfig {
  const raw = process.env.SETTINGS_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      'SETTINGS_ENCRYPTION_KEY is required. Generate one with: openssl rand -base64 32',
    );
  }

  let key: Buffer;
  try {
    key = Buffer.from(raw, 'base64');
  } catch {
    throw new Error('SETTINGS_ENCRYPTION_KEY must be valid base64');
  }
  if (key.length !== 32) {
    throw new Error(
      `SETTINGS_ENCRYPTION_KEY must decode to 32 bytes (AES-256); got ${key.length}`,
    );
  }

  return {
    port: parseInt(process.env.PORT ?? '3001', 10),
    database: { url: process.env.DATABASE_URL! },
    minio: {
      endPoint: process.env.MINIO_ENDPOINT ?? 'localhost',
      port: parseInt(process.env.MINIO_PORT ?? '9000', 10),
      accessKey: process.env.MINIO_ACCESS_KEY ?? 'minioadmin',
      secretKey: process.env.MINIO_SECRET_KEY ?? 'minioadmin',
      bucket: process.env.MINIO_BUCKET ?? 'embers-tiles',
    },
    settingsEncryptionKey: key,
  };
}

export const config = loadConfig();
```

- [ ] **Step 5: Run the test again**

```
pnpm --filter @embers/backend test tests/config.test.ts
```

Expected: PASS. If it fails because of Vitest cache, run `pnpm --filter @embers/backend test -- --no-cache`.

- [ ] **Step 6: Commit**

```bash
git add .env.example packages/backend/src/config.ts packages/backend/tests/config.test.ts
git commit -m "feat(backend): add SETTINGS_ENCRYPTION_KEY and fail-fast config validation"
```

---

## Task 2: Crypto module (AES-256-GCM)

**Files:**
- Create: `packages/backend/src/ai/crypto.ts`
- Create: `packages/backend/tests/ai/crypto.test.ts`

- [ ] **Step 1: Write failing tests**

Create `packages/backend/tests/ai/crypto.test.ts`:

```ts
import { describe, it, expect, beforeAll } from 'vitest';

describe('crypto', () => {
  let encrypt: typeof import('../../src/ai/crypto.js').encrypt;
  let decrypt: typeof import('../../src/ai/crypto.js').decrypt;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    ({ encrypt, decrypt } = await import('../../src/ai/crypto.js'));
  });

  it('round-trips plaintext', () => {
    const { ciphertext, iv, authTag } = encrypt('sk-test-123');
    expect(decrypt(ciphertext, iv, authTag)).toBe('sk-test-123');
  });

  it('uses a fresh IV each time', () => {
    const a = encrypt('same');
    const b = encrypt('same');
    expect(a.iv.equals(b.iv)).toBe(false);
  });

  it('throws when ciphertext is tampered', () => {
    const { ciphertext, iv, authTag } = encrypt('secret');
    ciphertext[0] ^= 0xff;
    expect(() => decrypt(ciphertext, iv, authTag)).toThrow();
  });

  it('throws when auth tag is tampered', () => {
    const { ciphertext, iv, authTag } = encrypt('secret');
    authTag[0] ^= 0xff;
    expect(() => decrypt(ciphertext, iv, authTag)).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify failure**

```
pnpm --filter @embers/backend test tests/ai/crypto.test.ts
```

Expected: FAIL — module does not exist.

- [ ] **Step 3: Implement `packages/backend/src/ai/crypto.ts`**

```ts
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { config } from '../config.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

export interface EncryptedBlob {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export function encrypt(plaintext: string): EncryptedBlob {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, config.settingsEncryptionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return { ciphertext, iv, authTag };
}

export function decrypt(ciphertext: Buffer, iv: Buffer, authTag: Buffer): string {
  const decipher = createDecipheriv(ALGORITHM, config.settingsEncryptionKey, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString('utf8');
}
```

- [ ] **Step 4: Run test to verify passes**

```
pnpm --filter @embers/backend test tests/ai/crypto.test.ts
```

Expected: PASS (all 4 cases).

- [ ] **Step 5: Commit**

```bash
git add packages/backend/src/ai/crypto.ts packages/backend/tests/ai/crypto.test.ts
git commit -m "feat(backend): add AES-256-GCM crypto module"
```

---

## Task 3: Prisma schema — `AiProviderCredential` and `AiSettings`

**Files:**
- Modify: `packages/backend/prisma/schema.prisma`
- Generated: `packages/backend/prisma/migrations/<ts>_ai_settings/migration.sql` (via `prisma migrate dev`)
- Affected (regenerated): `packages/backend/src/generated/prisma/**`

- [ ] **Step 1: Append the two models to `schema.prisma`**

Add at the end of `packages/backend/prisma/schema.prisma`:

```prisma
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

- [ ] **Step 2: Run the migration**

```
cd packages/backend && npx prisma migrate dev --name ai_settings
```

Expected: a new migration directory `prisma/migrations/<timestamp>_ai_settings/` with `migration.sql` that includes `CREATE TABLE "AiProviderCredential"` and `CREATE TABLE "AiSettings"`. The Prisma client is regenerated.

- [ ] **Step 3: Run the existing backend tests**

```
pnpm --filter @embers/backend test
```

Expected: PASS — no existing tests depend on the schema in a way that breaks.

- [ ] **Step 4: Commit**

```bash
git add packages/backend/prisma/schema.prisma \
        packages/backend/prisma/migrations \
        packages/backend/src/generated/prisma
git commit -m "feat(backend): add AiProviderCredential and AiSettings tables"
```

---

## Task 4: Provider interfaces and shared types

**Files:**
- Create: `packages/backend/src/ai/types.ts`

- [ ] **Step 1: Write `packages/backend/src/ai/types.ts`**

```ts
import type { OutputSizeKey } from '@embers/shared';

export interface ProcessPromptParams {
  userDescription: string;
  colorMap: Record<string, string>;
  stylePrompt: string;
  themePrompt: string;
}

export interface GenerateImageParams {
  prompt: string;
  inputImage?: Buffer;
  outputSize: OutputSizeKey;
}

export interface TextProvider {
  generateText(params: { system: string; user: string }): Promise<string>;
}

export interface ImageProvider {
  generateImage(params: GenerateImageParams): Promise<Buffer>;
  getPromptEngineeringRules(): string;
}

export type ProviderKind = 'text' | 'image';

export interface ProviderModelDescriptor {
  id: string;
  label: string;
  kind: ProviderKind;
  isDefault?: boolean;
}

export interface ProviderModule {
  id: string;
  label: string;
  kinds: ProviderKind[];
  models: ProviderModelDescriptor[];
  supportedOutputSizes: OutputSizeKey[];
  createTextProvider(config: { apiKey: string; model: string }): TextProvider;
  createImageProvider(config: { apiKey: string; model: string }): ImageProvider;
}

export class ProvidersNotConfiguredError extends Error {
  constructor(public readonly missing: string[]) {
    super(`Providers not configured: ${missing.join(', ')}`);
    this.name = 'ProvidersNotConfiguredError';
  }
}
```

- [ ] **Step 2: Type-check**

```
pnpm --filter @embers/backend exec tsc --noEmit
```

Expected: no errors. (`OutputSizeKey` import resolves via `@embers/shared`.)

- [ ] **Step 3: Commit**

```bash
git add packages/backend/src/ai/types.ts
git commit -m "feat(backend): add AI provider type definitions"
```

---

## Task 5: Remove Gemini-specific fields from shared `aspect-ratios`

**Files:**
- Modify: `packages/shared/src/constants/aspect-ratios.ts`

- [ ] **Step 1: Replace the file with the slimmed-down version**

```ts
export const OUTPUT_SIZES = {
  '16:9':  { width: 1536, height: 864,  label: '16:9' },
  '3:2':   { width: 1536, height: 1024, label: '3:2' },
  '4:3':   { width: 1365, height: 1024, label: '4:3' },
  '1:1':   { width: 1024, height: 1024, label: '1:1' },
  '3:4':   { width: 1024, height: 1365, label: '3:4' },
  '2:3':   { width: 1024, height: 1536, label: '2:3' },
  '9:16':  { width: 864,  height: 1536, label: '9:16' },
  '21:9':  { width: 1536, height: 658,  label: '21:9' },
} as const;

export type OutputSizeKey = keyof typeof OUTPUT_SIZES;

// Backwards-compat aliases kept only because other files import them by these names.
export const ASPECT_RATIOS = OUTPUT_SIZES;
export type AspectRatioKey = OutputSizeKey;
export const IMAGE_SIZES = { '1K': 1024 } as const;
export type ImageSizeKey = keyof typeof IMAGE_SIZES;

export const REGION_SCALES = {
  S: { factor: 0.5, label: 'S' },
  M: { factor: 1,   label: 'M' },
  L: { factor: 2,   label: 'L' },
} as const;

export type RegionScaleKey = keyof typeof REGION_SCALES;

export function getRegionDimensions(outputSize: OutputSizeKey, scale: RegionScaleKey = 'M'): { width: number; height: number } {
  const size = OUTPUT_SIZES[outputSize];
  const factor = REGION_SCALES[scale].factor;
  return { width: Math.round(size.width * factor), height: Math.round(size.height * factor) };
}
```

- [ ] **Step 2: Build the shared package**

```
pnpm --filter @embers/shared build
```

Expected: clean TypeScript build.

- [ ] **Step 3: Type-check the monorepo**

```
pnpm --filter @embers/backend exec tsc --noEmit
pnpm --filter @embers/frontend exec tsc --noEmit
```

Expected: errors where code references `geminiAspect` or `apiSize` — these are resolved in later tasks (generation.store, old ai.service.ts which is deleted). Note the failing files; they are covered by Tasks 12 and 18.

- [ ] **Step 4: Commit**

```bash
git add packages/shared/src/constants/aspect-ratios.ts
git commit -m "refactor(shared): drop provider-specific fields from OUTPUT_SIZES"
```

---

## Task 6: Gemini provider module

**Files:**
- Create: `packages/backend/src/ai/providers/gemini/prompt-rules.ts`
- Create: `packages/backend/src/ai/providers/gemini/text-provider.ts`
- Create: `packages/backend/src/ai/providers/gemini/image-provider.ts`
- Create: `packages/backend/src/ai/providers/gemini/index.ts`

- [ ] **Step 1: Create `prompt-rules.ts`** — copy the existing Gemini-tuned system prompt verbatim from `src/services/ai.service.ts`.

```ts
export const GEMINI_PROMPT_ENGINEERING_RULES = `You are a prompt engineer specializing in 2D side-scrolling platformer art generation for Google Gemini image model.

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
11. Do NOT mention game mechanics, player actions, or UI elements.`;
```

- [ ] **Step 2: Create `text-provider.ts`**

```ts
import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { TextProvider } from '../../types.js';

export class GeminiTextProvider implements TextProvider {
  private readonly model: string;
  private readonly apiKey: string;

  constructor(config: { apiKey: string; model: string }) {
    this.apiKey = config.apiKey;
    this.model = config.model;
  }

  async generateText(params: { system: string; user: string }): Promise<string> {
    const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
    const { text } = await generateText({
      model: google(this.model),
      system: params.system,
      prompt: params.user,
    });
    return text;
  }
}
```

- [ ] **Step 3: Create `image-provider.ts`**

```ts
import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { ImageProvider, GenerateImageParams } from '../../types.js';
import { GEMINI_PROMPT_ENGINEERING_RULES } from './prompt-rules.js';

export class GeminiImageProvider implements ImageProvider {
  private readonly model: string;
  private readonly apiKey: string;

  constructor(config: { apiKey: string; model: string }) {
    this.apiKey = config.apiKey;
    this.model = config.model;
  }

  getPromptEngineeringRules(): string {
    return GEMINI_PROMPT_ENGINEERING_RULES;
  }

  async generateImage(params: GenerateImageParams): Promise<Buffer> {
    const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
    const finalPrompt = `${params.prompt}\n\nNo text, no watermarks, no extra elements.`;

    console.log(
      `[gemini] generateImage: model=${this.model}, hasInput=${!!params.inputImage}, aspectRatio=${params.outputSize}`,
    );

    const content: Array<
      { type: 'text'; text: string } | { type: 'image'; image: Buffer; mediaType: string }
    > = [{ type: 'text', text: finalPrompt }];

    if (params.inputImage) {
      content.push({ type: 'image', image: params.inputImage, mediaType: 'image/png' });
    }

    const result = await generateText({
      model: google(this.model),
      providerOptions: {
        google: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: params.outputSize },
        },
      },
      messages: [{ role: 'user', content }],
      abortSignal: AbortSignal.timeout(240_000),
    });

    const imageFile = result.files?.find((f) => f.mediaType.startsWith('image/'));
    if (!imageFile) throw new Error('No image returned from Gemini model');
    return Buffer.from(imageFile.uint8Array);
  }
}
```

- [ ] **Step 4: Create `index.ts`**

```ts
import type { ProviderModule } from '../../types.js';
import { GeminiTextProvider } from './text-provider.js';
import { GeminiImageProvider } from './image-provider.js';

export const geminiProvider: ProviderModule = {
  id: 'gemini',
  label: 'Google Gemini',
  kinds: ['text', 'image'],
  models: [
    { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', kind: 'text', isDefault: true },
    {
      id: 'gemini-3.1-flash-image-preview',
      label: 'Gemini 3.1 Flash (image)',
      kind: 'image',
      isDefault: true,
    },
  ],
  supportedOutputSizes: ['16:9', '3:2', '4:3', '1:1', '3:4', '2:3', '9:16', '21:9'],
  createTextProvider: (cfg) => new GeminiTextProvider(cfg),
  createImageProvider: (cfg) => new GeminiImageProvider(cfg),
};
```

- [ ] **Step 5: Type-check**

```
pnpm --filter @embers/backend exec tsc --noEmit
```

Expected: no errors within `src/ai/`. (Existing `src/services/ai.service.ts` may error because of shared-package change from Task 5 — ignore, it is deleted in Task 13.)

- [ ] **Step 6: Commit**

```bash
git add packages/backend/src/ai/providers/gemini
git commit -m "feat(backend): add Gemini provider module"
```

---

## Task 7: OpenAI provider module

**Files:**
- Modify: `packages/backend/package.json` (add `@ai-sdk/openai`)
- Create: `packages/backend/src/ai/providers/openai/prompt-rules.ts`
- Create: `packages/backend/src/ai/providers/openai/text-provider.ts`
- Create: `packages/backend/src/ai/providers/openai/image-provider.ts`
- Create: `packages/backend/src/ai/providers/openai/index.ts`

- [ ] **Step 1: Add dependency**

```
pnpm --filter @embers/backend add @ai-sdk/openai
```

Expected: `@ai-sdk/openai` appears in `dependencies`, lockfile updated.

- [ ] **Step 2: Create `prompt-rules.ts`** — tuned for `gpt-image-2` (reasoning-capable, strong text rendering, stricter about layout/planning).

```ts
export const OPENAI_PROMPT_ENGINEERING_RULES = `You are a prompt engineer specializing in 2D side-scrolling platformer art generation for the OpenAI gpt-image-2 model.

INPUT: You receive four XML-tagged sections:
- <style>: The visual art style — a high-priority anchor. Preserve these phrases verbatim in your output; do not rephrase or drop descriptors.
- <theme>: The biome/environment — a high-priority anchor. Preserve the core theme meaning; adjust only for grammatical flow.
- <scene>: The specific scene to depict. Expand this into concrete visual detail.
- <sketch-colors>: Hex-to-meaning mapping for the color-coded sketch image that accompanies the prompt. You MUST reproduce these mappings EXACTLY at the end of your output in the format: "Sketch color meanings: #hex = description, #hex = description". Do NOT alter hex values, change descriptions, or omit any color. If no <sketch-colors> section is provided, omit this line entirely.

OUTPUT RULES:
1. Write one dense descriptive paragraph describing what the scene LOOKS LIKE — not instructions to the model.
2. Order: subject and scene first, then environment and spatial layout, then materials and textures, then lighting and color palette, then style descriptors last. This ordering works best with gpt-image-2's planning stage.
3. Be explicit about spatial relationships (foreground/midground/background, left/right) — gpt-image-2 rewards precise composition.
4. Preserve <style> and <theme> phrases verbatim as visual anchors for cross-tile consistency.
5. Write in English regardless of input language.
6. Keep under 160 words. No filler, no politeness, no meta language ("a picture of", "an image showing").
7. No repetition — if style already mentions a color or mood, do not restate it from the scene.
8. End the descriptive paragraph with: "No text, no watermarks, no extra elements."
9. On a new line, append the sketch color meanings exactly as provided (if any).
10. Do NOT mention game mechanics, player actions, UI, HUD, or controls.`;
```

- [ ] **Step 3: Create `text-provider.ts`**

```ts
import { generateText } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import type { TextProvider } from '../../types.js';

export class OpenAiTextProvider implements TextProvider {
  private readonly model: string;
  private readonly apiKey: string;

  constructor(config: { apiKey: string; model: string }) {
    this.apiKey = config.apiKey;
    this.model = config.model;
  }

  async generateText(params: { system: string; user: string }): Promise<string> {
    const openai = createOpenAI({ apiKey: this.apiKey });
    const { text } = await generateText({
      model: openai(this.model),
      system: params.system,
      prompt: params.user,
    });
    return text;
  }
}
```

- [ ] **Step 4: Create `image-provider.ts`**

`gpt-image-2` supports only three output sizes. We map internally from our shared `OutputSizeKey`.

```ts
import { generateImage } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import type { ImageProvider, GenerateImageParams } from '../../types.js';
import type { OutputSizeKey } from '@embers/shared';
import { OPENAI_PROMPT_ENGINEERING_RULES } from './prompt-rules.js';

const SIZE_MAP: Record<string, '1024x1024' | '1536x1024' | '1024x1536'> = {
  '1:1': '1024x1024',
  '3:2': '1536x1024',
  '2:3': '1024x1536',
};

function toOpenAiSize(key: OutputSizeKey): '1024x1024' | '1536x1024' | '1024x1536' {
  const mapped = SIZE_MAP[key];
  if (!mapped) {
    throw new Error(`OpenAI image provider does not support output size '${key}'`);
  }
  return mapped;
}

export class OpenAiImageProvider implements ImageProvider {
  private readonly model: string;
  private readonly apiKey: string;

  constructor(config: { apiKey: string; model: string }) {
    this.apiKey = config.apiKey;
    this.model = config.model;
  }

  getPromptEngineeringRules(): string {
    return OPENAI_PROMPT_ENGINEERING_RULES;
  }

  async generateImage(params: GenerateImageParams): Promise<Buffer> {
    const openai = createOpenAI({ apiKey: this.apiKey });
    const size = toOpenAiSize(params.outputSize);
    const finalPrompt = `${params.prompt}\n\nNo text, no watermarks, no extra elements.`;

    console.log(
      `[openai] generateImage: model=${this.model}, hasInput=${!!params.inputImage}, size=${size}`,
    );

    const { images } = await generateImage({
      model: openai.image(this.model),
      prompt: params.inputImage
        ? { text: finalPrompt, images: [params.inputImage] }
        : finalPrompt,
      size,
      providerOptions: { openai: { quality: 'high' } },
      abortSignal: AbortSignal.timeout(240_000),
    });

    const first = images[0];
    if (!first) throw new Error('No image returned from OpenAI model');
    return Buffer.from(first.uint8Array);
  }
}
```

- [ ] **Step 5: Create `index.ts`**

```ts
import type { ProviderModule } from '../../types.js';
import { OpenAiTextProvider } from './text-provider.js';
import { OpenAiImageProvider } from './image-provider.js';

export const openaiProvider: ProviderModule = {
  id: 'openai',
  label: 'OpenAI',
  kinds: ['text', 'image'],
  models: [
    { id: 'gpt-5.4', label: 'GPT-5.4', kind: 'text', isDefault: true },
    { id: 'gpt-image-2', label: 'GPT Image 2', kind: 'image', isDefault: true },
  ],
  supportedOutputSizes: ['3:2', '1:1', '2:3'],
  createTextProvider: (cfg) => new OpenAiTextProvider(cfg),
  createImageProvider: (cfg) => new OpenAiImageProvider(cfg),
};
```

- [ ] **Step 6: Type-check**

```
pnpm --filter @embers/backend exec tsc --noEmit
```

Expected: no errors inside `src/ai/providers/`.

- [ ] **Step 7: Commit**

```bash
git add packages/backend/package.json pnpm-lock.yaml packages/backend/src/ai/providers/openai
git commit -m "feat(backend): add OpenAI provider module with gpt-image-2 support"
```

---

## Task 8: Registry + AIService façade

**Files:**
- Create: `packages/backend/src/ai/registry.ts`
- Create: `packages/backend/src/ai/service.ts`
- Create: `packages/backend/tests/ai/registry.test.ts`

- [ ] **Step 1: Write failing test `tests/ai/registry.test.ts`**

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import type { OutputSizeKey } from '@embers/shared';
import { OUTPUT_SIZES } from '@embers/shared';

describe('registry', () => {
  let registry: typeof import('../../src/ai/registry.js').registry;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    ({ registry } = await import('../../src/ai/registry.js'));
  });

  it('includes gemini and openai', () => {
    expect(registry.all().map((p) => p.id).sort()).toEqual(['gemini', 'openai']);
  });

  it('each provider declares at least one model per supported kind', () => {
    for (const p of registry.all()) {
      for (const kind of p.kinds) {
        const hasModel = p.models.some((m) => m.kind === kind);
        expect(hasModel, `${p.id} missing ${kind} model`).toBe(true);
      }
    }
  });

  it('image providers only declare supported sizes from shared OUTPUT_SIZES', () => {
    const validKeys = new Set<OutputSizeKey>(Object.keys(OUTPUT_SIZES) as OutputSizeKey[]);
    for (const p of registry.all()) {
      if (!p.kinds.includes('image')) continue;
      for (const key of p.supportedOutputSizes) {
        expect(validKeys.has(key), `${p.id}: ${key} is not a valid OutputSizeKey`).toBe(true);
      }
    }
  });

  it('get() returns the provider, unknown id returns undefined', () => {
    expect(registry.get('gemini')?.label).toBe('Google Gemini');
    expect(registry.get('nope')).toBeUndefined();
  });

  it('each image provider has at least one image model with isDefault=true', () => {
    for (const p of registry.all()) {
      if (!p.kinds.includes('image')) continue;
      const defaults = p.models.filter((m) => m.kind === 'image' && m.isDefault);
      expect(defaults.length, `${p.id} missing default image model`).toBeGreaterThanOrEqual(1);
    }
  });
});
```

- [ ] **Step 2: Run test to confirm failure**

```
pnpm --filter @embers/backend test tests/ai/registry.test.ts
```

Expected: FAIL — registry does not exist.

- [ ] **Step 3: Implement `packages/backend/src/ai/registry.ts`**

```ts
import type { ProviderModule } from './types.js';
import { geminiProvider } from './providers/gemini/index.js';
import { openaiProvider } from './providers/openai/index.js';

const providers: ProviderModule[] = [geminiProvider, openaiProvider];

export const registry = {
  all(): ProviderModule[] {
    return providers;
  },
  get(id: string): ProviderModule | undefined {
    return providers.find((p) => p.id === id);
  },
};
```

- [ ] **Step 4: Implement `packages/backend/src/ai/service.ts`**

```ts
import type {
  TextProvider,
  ImageProvider,
  ProcessPromptParams,
  GenerateImageParams,
} from './types.js';

function buildUserMessage(params: ProcessPromptParams): string {
  const colorDescription = Object.entries(params.colorMap)
    .filter(([, meaning]) => meaning.trim())
    .map(([hex, meaning]) => `${hex} = ${meaning}`)
    .join(', ');

  return [
    `<style>${params.stylePrompt}</style>`,
    `<theme>${params.themePrompt}</theme>`,
    `<scene>${params.userDescription}</scene>`,
    colorDescription ? `<sketch-colors>${colorDescription}</sketch-colors>` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export class AIService {
  constructor(
    private readonly textProvider: TextProvider,
    private readonly imageProvider: ImageProvider,
  ) {}

  async processPrompt(params: ProcessPromptParams): Promise<string> {
    return this.textProvider.generateText({
      system: this.imageProvider.getPromptEngineeringRules(),
      user: buildUserMessage(params),
    });
  }

  buildFinalPrompt(params: { prompt: string }): string {
    return `${params.prompt}\n\nNo text, no watermarks, no extra elements.`;
  }

  async generateImage(params: GenerateImageParams): Promise<Buffer> {
    return this.imageProvider.generateImage(params);
  }
}
```

- [ ] **Step 5: Run tests**

```
pnpm --filter @embers/backend test tests/ai/registry.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/backend/src/ai/registry.ts packages/backend/src/ai/service.ts packages/backend/tests/ai/registry.test.ts
git commit -m "feat(backend): add provider registry and AIService façade"
```

---

## Task 9: AiFactory with cache

**Files:**
- Create: `packages/backend/src/ai/factory.ts`
- Create: `packages/backend/tests/ai/factory.test.ts`

- [ ] **Step 1: Write failing integration test `tests/ai/factory.test.ts`**

This test uses the real Prisma client against `embers_test` DB to verify the full flow.

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { PrismaClient } from '../../src/generated/prisma/client.js';

describe('AiFactory', () => {
  let prisma: PrismaClient;
  let AiFactory: typeof import('../../src/ai/factory.js').AiFactory;
  let ProvidersNotConfiguredError: typeof import('../../src/ai/types.js').ProvidersNotConfiguredError;
  let encrypt: typeof import('../../src/ai/crypto.js').encrypt;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    prisma = new PrismaClient();
    ({ AiFactory } = await import('../../src/ai/factory.js'));
    ({ ProvidersNotConfiguredError } = await import('../../src/ai/types.js'));
    ({ encrypt } = await import('../../src/ai/crypto.js'));
  });

  beforeEach(async () => {
    await prisma.aiProviderCredential.deleteMany();
    await prisma.aiSettings.deleteMany();
  });

  it('throws ProvidersNotConfigured when no settings row exists', async () => {
    const factory = new AiFactory(prisma);
    await expect(factory.create()).rejects.toBeInstanceOf(ProvidersNotConfiguredError);
  });

  it('throws when active text provider has no credential', async () => {
    await prisma.aiSettings.create({
      data: {
        id: 1,
        textProviderId: 'gemini',
        textModel: 'gemini-2.5-flash',
        imageProviderId: 'gemini',
        imageModel: 'gemini-3.1-flash-image-preview',
      },
    });
    const factory = new AiFactory(prisma);
    await expect(factory.create()).rejects.toBeInstanceOf(ProvidersNotConfiguredError);
  });

  it('builds an AIService when everything is configured', async () => {
    const blob = encrypt('fake-gemini-key');
    await prisma.aiProviderCredential.create({
      data: {
        providerId: 'gemini',
        apiKeyCiphertext: blob.ciphertext,
        apiKeyIv: blob.iv,
        apiKeyAuthTag: blob.authTag,
      },
    });
    await prisma.aiSettings.create({
      data: {
        id: 1,
        textProviderId: 'gemini',
        textModel: 'gemini-2.5-flash',
        imageProviderId: 'gemini',
        imageModel: 'gemini-3.1-flash-image-preview',
      },
    });

    const factory = new AiFactory(prisma);
    const service = await factory.create();
    expect(service).toBeDefined();
    expect(typeof service.processPrompt).toBe('function');
    expect(typeof service.generateImage).toBe('function');
  });

  it('caches the service and reuses it on second call', async () => {
    const blob = encrypt('fake-gemini-key');
    await prisma.aiProviderCredential.create({
      data: {
        providerId: 'gemini',
        apiKeyCiphertext: blob.ciphertext,
        apiKeyIv: blob.iv,
        apiKeyAuthTag: blob.authTag,
      },
    });
    await prisma.aiSettings.create({
      data: {
        id: 1,
        textProviderId: 'gemini',
        textModel: 'gemini-2.5-flash',
        imageProviderId: 'gemini',
        imageModel: 'gemini-3.1-flash-image-preview',
      },
    });

    const factory = new AiFactory(prisma);
    const a = await factory.create();
    const b = await factory.create();
    expect(a).toBe(b);

    factory.invalidate();
    const c = await factory.create();
    expect(c).not.toBe(a);
  });
});
```

- [ ] **Step 2: Run test to confirm failure**

```
pnpm --filter @embers/backend test tests/ai/factory.test.ts
```

Expected: FAIL — factory does not exist.

- [ ] **Step 3: Implement `packages/backend/src/ai/factory.ts`**

```ts
import type { PrismaClient } from '../generated/prisma/client.js';
import { AIService } from './service.js';
import { registry } from './registry.js';
import { decrypt } from './crypto.js';
import { ProvidersNotConfiguredError } from './types.js';

const CACHE_TTL_MS = 60_000;

export class AiFactory {
  private cache: { service: AIService; expiresAt: number } | null = null;

  constructor(private readonly prisma: PrismaClient) {}

  invalidate(): void {
    this.cache = null;
  }

  async create(): Promise<AIService> {
    if (this.cache && this.cache.expiresAt > Date.now()) {
      return this.cache.service;
    }

    const settings = await this.prisma.aiSettings.findUnique({ where: { id: 1 } });
    const missing: string[] = [];

    if (!settings?.textProviderId || !settings.textModel) missing.push('text');
    if (!settings?.imageProviderId || !settings.imageModel) missing.push('image');
    if (missing.length > 0) throw new ProvidersNotConfiguredError(missing);

    const textProviderId = settings.textProviderId!;
    const imageProviderId = settings.imageProviderId!;

    const credentialRows = await this.prisma.aiProviderCredential.findMany({
      where: { providerId: { in: [textProviderId, imageProviderId] } },
    });
    const credentials = new Map(credentialRows.map((r) => [r.providerId, r]));

    for (const id of [textProviderId, imageProviderId]) {
      if (!credentials.has(id)) missing.push(`credential:${id}`);
    }
    if (missing.length > 0) throw new ProvidersNotConfiguredError(missing);

    const textModule = registry.get(textProviderId);
    const imageModule = registry.get(imageProviderId);
    if (!textModule) throw new Error(`Unknown provider: ${textProviderId}`);
    if (!imageModule) throw new Error(`Unknown provider: ${imageProviderId}`);

    const textCred = credentials.get(textProviderId)!;
    const imageCred = credentials.get(imageProviderId)!;

    const textApiKey = decrypt(textCred.apiKeyCiphertext, textCred.apiKeyIv, textCred.apiKeyAuthTag);
    const imageApiKey = decrypt(
      imageCred.apiKeyCiphertext,
      imageCred.apiKeyIv,
      imageCred.apiKeyAuthTag,
    );

    const textProvider = textModule.createTextProvider({
      apiKey: textApiKey,
      model: settings.textModel!,
    });
    const imageProvider = imageModule.createImageProvider({
      apiKey: imageApiKey,
      model: settings.imageModel!,
    });

    const service = new AIService(textProvider, imageProvider);
    this.cache = { service, expiresAt: Date.now() + CACHE_TTL_MS };
    return service;
  }
}
```

- [ ] **Step 4: Run tests**

```
pnpm --filter @embers/backend test tests/ai/factory.test.ts
```

Expected: all 4 cases PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/backend/src/ai/factory.ts packages/backend/tests/ai/factory.test.ts
git commit -m "feat(backend): add AiFactory with credential decryption and 60s cache"
```

---

## Task 10: Settings routes

**Files:**
- Create: `packages/backend/src/routes/settings.ts`
- Create: `packages/backend/tests/routes/settings.test.ts`
- Modify: `packages/backend/src/types.d.ts`

- [ ] **Step 1: Write failing test `tests/routes/settings.test.ts`**

```ts
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';

describe('settings routes', () => {
  let app: FastifyInstance;
  let prisma: PrismaClient;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    prisma = new PrismaClient();

    const { AiFactory } = await import('../../src/ai/factory.js');
    const { settingsRoutes } = await import('../../src/routes/settings.js');

    app = Fastify();
    app.decorate('prisma', prisma);
    app.decorate('aiFactory', new AiFactory(prisma));
    await app.register(settingsRoutes);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.aiProviderCredential.deleteMany();
    await prisma.aiSettings.deleteMany();
  });

  it('GET /api/settings/ai/providers returns registry metadata', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/settings/ai/providers' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.map((p: any) => p.id).sort()).toEqual(['gemini', 'openai']);
    expect(body[0]).toHaveProperty('models');
    expect(body[0]).toHaveProperty('supportedOutputSizes');
  });

  it('GET /api/settings/ai reports no credentials initially', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/settings/ai' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.active.text).toBeNull();
    expect(body.active.image).toBeNull();
    expect(body.credentials.every((c: any) => c.configured === false)).toBe(true);
  });

  it('PUT credential then GET reports configured=true, no ciphertext leaked', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/settings/ai/credentials/gemini',
      payload: { apiKey: 'real-key' },
    });
    const res = await app.inject({ method: 'GET', url: '/api/settings/ai' });
    const body = res.json();
    const gem = body.credentials.find((c: any) => c.providerId === 'gemini');
    expect(gem.configured).toBe(true);
    expect(JSON.stringify(body)).not.toContain('real-key');
    expect(JSON.stringify(body)).not.toMatch(/ciphertext/i);
  });

  it('DELETE credential removes it', async () => {
    await app.inject({
      method: 'PUT',
      url: '/api/settings/ai/credentials/gemini',
      payload: { apiKey: 'real-key' },
    });
    await app.inject({ method: 'DELETE', url: '/api/settings/ai/credentials/gemini' });
    const res = await app.inject({ method: 'GET', url: '/api/settings/ai' });
    const body = res.json();
    const gem = body.credentials.find((c: any) => c.providerId === 'gemini');
    expect(gem.configured).toBe(false);
  });

  it('PUT /active rejects unknown providerId', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/settings/ai/active',
      payload: { text: { providerId: 'nope', model: 'x' } },
    });
    expect(res.statusCode).toBe(400);
  });

  it('PUT /active rejects model not belonging to provider+kind', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/settings/ai/active',
      payload: {
        text: { providerId: 'gemini', model: 'gpt-image-2' },
      },
    });
    expect(res.statusCode).toBe(400);
  });

  it('PUT /active persists a valid selection', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/settings/ai/active',
      payload: {
        text: { providerId: 'gemini', model: 'gemini-2.5-flash' },
        image: { providerId: 'openai', model: 'gpt-image-2' },
      },
    });
    expect(res.statusCode).toBe(204);
    const getRes = await app.inject({ method: 'GET', url: '/api/settings/ai' });
    const body = getRes.json();
    expect(body.active.text).toEqual({ providerId: 'gemini', model: 'gemini-2.5-flash' });
    expect(body.active.image).toEqual({ providerId: 'openai', model: 'gpt-image-2' });
  });
});
```

- [ ] **Step 2: Run the test to confirm failure**

```
pnpm --filter @embers/backend test tests/routes/settings.test.ts
```

Expected: FAIL — `settings.ts` route file does not exist, Fastify can't decorate `aiFactory`.

- [ ] **Step 3: Extend `packages/backend/src/types.d.ts`**

Read the existing file first; then replace `ai: AIService` with `aiFactory`. Expected full content after edit:

```ts
import type { PrismaClient } from './generated/prisma/client.js';
import type { StorageService } from './services/storage.service.js';
import type { AiFactory } from './ai/factory.js';
import type { ImageComposerService } from './services/image-composer.service.js';

declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
    storage: StorageService;
    aiFactory: AiFactory;
    imageComposer: ImageComposerService;
  }
}
```

- [ ] **Step 4: Implement `packages/backend/src/routes/settings.ts`**

```ts
import type { FastifyInstance } from 'fastify';
import { registry } from '../ai/registry.js';
import { encrypt } from '../ai/crypto.js';

export async function settingsRoutes(app: FastifyInstance) {
  const prisma = app.prisma;

  app.get('/api/settings/ai/providers', async () => {
    return registry.all().map((p) => ({
      id: p.id,
      label: p.label,
      kinds: p.kinds,
      models: p.models,
      supportedOutputSizes: p.supportedOutputSizes,
    }));
  });

  app.get('/api/settings/ai', async () => {
    const settings = await prisma.aiSettings.findUnique({ where: { id: 1 } });
    const credRows = await prisma.aiProviderCredential.findMany({
      select: { providerId: true },
    });
    const configured = new Set(credRows.map((c) => c.providerId));

    return {
      active: {
        text:
          settings?.textProviderId && settings.textModel
            ? { providerId: settings.textProviderId, model: settings.textModel }
            : null,
        image:
          settings?.imageProviderId && settings.imageModel
            ? { providerId: settings.imageProviderId, model: settings.imageModel }
            : null,
      },
      credentials: registry.all().map((p) => ({
        providerId: p.id,
        configured: configured.has(p.id),
      })),
    };
  });

  app.put<{ Params: { providerId: string }; Body: { apiKey: string } }>(
    '/api/settings/ai/credentials/:providerId',
    {
      schema: {
        body: {
          type: 'object',
          required: ['apiKey'],
          properties: { apiKey: { type: 'string', minLength: 1 } },
        },
      },
    },
    async (request, reply) => {
      const { providerId } = request.params;
      if (!registry.get(providerId)) {
        return reply.status(400).send({ error: 'InvalidProvider', providerId });
      }
      const { apiKey } = request.body;
      const blob = encrypt(apiKey);
      await prisma.aiProviderCredential.upsert({
        where: { providerId },
        create: {
          providerId,
          apiKeyCiphertext: blob.ciphertext,
          apiKeyIv: blob.iv,
          apiKeyAuthTag: blob.authTag,
        },
        update: {
          apiKeyCiphertext: blob.ciphertext,
          apiKeyIv: blob.iv,
          apiKeyAuthTag: blob.authTag,
        },
      });
      app.aiFactory.invalidate();
      return reply.status(204).send();
    },
  );

  app.delete<{ Params: { providerId: string } }>(
    '/api/settings/ai/credentials/:providerId',
    async (request, reply) => {
      const { providerId } = request.params;
      await prisma.aiProviderCredential.deleteMany({ where: { providerId } });
      app.aiFactory.invalidate();
      return reply.status(204).send();
    },
  );

  app.put<{
    Body: {
      text?: { providerId: string; model: string } | null;
      image?: { providerId: string; model: string } | null;
    };
  }>(
    '/api/settings/ai/active',
    async (request, reply) => {
      const { text, image } = request.body ?? {};

      for (const [slot, choice] of [
        ['text', text],
        ['image', image],
      ] as const) {
        if (!choice) continue;
        const mod = registry.get(choice.providerId);
        if (!mod) {
          return reply.status(400).send({ error: 'InvalidProvider', slot, providerId: choice.providerId });
        }
        const model = mod.models.find((m) => m.id === choice.model && m.kind === slot);
        if (!model) {
          return reply
            .status(400)
            .send({ error: 'InvalidModel', slot, providerId: choice.providerId, model: choice.model });
        }
      }

      const existing = await prisma.aiSettings.findUnique({ where: { id: 1 } });
      const data = {
        textProviderId: text === null ? null : text?.providerId ?? existing?.textProviderId ?? null,
        textModel: text === null ? null : text?.model ?? existing?.textModel ?? null,
        imageProviderId:
          image === null ? null : image?.providerId ?? existing?.imageProviderId ?? null,
        imageModel: image === null ? null : image?.model ?? existing?.imageModel ?? null,
      };

      await prisma.aiSettings.upsert({
        where: { id: 1 },
        create: { id: 1, ...data },
        update: data,
      });
      app.aiFactory.invalidate();
      return reply.status(204).send();
    },
  );
}
```

- [ ] **Step 5: Run tests**

```
pnpm --filter @embers/backend test tests/routes/settings.test.ts
```

Expected: all 7 cases PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/backend/src/routes/settings.ts packages/backend/src/types.d.ts packages/backend/tests/routes/settings.test.ts
git commit -m "feat(backend): add settings routes for providers, credentials, active selection"
```

---

## Task 11: Update `generate.ts` routes and wire `AiFactory` in `server.ts`

**Files:**
- Modify: `packages/backend/src/routes/generate.ts`
- Modify: `packages/backend/src/server.ts`
- Delete: `packages/backend/src/services/ai.service.ts`
- Create: `packages/backend/tests/routes/generate.test.ts`

- [ ] **Step 1: Write failing test `tests/routes/generate.test.ts`**

```ts
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import { PrismaClient } from '../../src/generated/prisma/client.js';

describe('generate routes — configuration errors', () => {
  let app: FastifyInstance;
  let prisma: PrismaClient;

  beforeAll(async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    prisma = new PrismaClient();

    const { AiFactory } = await import('../../src/ai/factory.js');
    const { generateRoutes } = await import('../../src/routes/generate.js');
    const { StorageService } = await import('../../src/services/storage.service.js');
    const { ImageComposerService } = await import('../../src/services/image-composer.service.js');

    app = Fastify();
    app.decorate('prisma', prisma);
    app.decorate('aiFactory', new AiFactory(prisma));
    app.decorate(
      'storage',
      new StorageService({
        endPoint: 'localhost',
        port: 9000,
        accessKey: 'minioadmin',
        secretKey: 'minioadmin',
        bucket: 'test-bucket',
      }),
    );
    app.decorate('imageComposer', new ImageComposerService());
    await app.register(generateRoutes);
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.aiProviderCredential.deleteMany();
    await prisma.aiSettings.deleteMany();
  });

  it('POST /api/generate/prompt returns 400 ProvidersNotConfigured when nothing set', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate/prompt',
      payload: {
        userDescription: 'a cave',
        colorMap: {},
        stylePrompt: 'pixel art',
        themePrompt: 'dungeon',
      },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.error).toBe('ProvidersNotConfigured');
    expect(body.missing).toEqual(expect.arrayContaining(['text', 'image']));
  });

  it('POST /api/generate/prompt returns 400 when credentials missing', async () => {
    await prisma.aiSettings.create({
      data: {
        id: 1,
        textProviderId: 'gemini',
        textModel: 'gemini-2.5-flash',
        imageProviderId: 'gemini',
        imageModel: 'gemini-3.1-flash-image-preview',
      },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/api/generate/prompt',
      payload: {
        userDescription: 'a cave',
        colorMap: {},
        stylePrompt: 'pixel art',
        themePrompt: 'dungeon',
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().missing).toContain('credential:gemini');
  });
});
```

- [ ] **Step 2: Run test to confirm failure**

```
pnpm --filter @embers/backend test tests/routes/generate.test.ts
```

Expected: FAIL — generate routes still reference the old `app.ai`.

- [ ] **Step 3: Rewrite `packages/backend/src/routes/generate.ts`**

Change the top of the file and every `ai` reference inside handlers. Replace:

```ts
import type { AIService } from '../services/ai.service.js';
```

with:

```ts
import { ProvidersNotConfiguredError } from '../ai/types.js';
```

Remove the module-level `const ai = app.ai;` at the top of `generateRoutes` (it was grabbing the decorator once). Instead, each handler resolves the service from the factory at call time (factory has its own 60 s cache, so this is cheap).

Concrete replacement for each handler:

**`POST /api/generate/prompt`** handler body becomes:

```ts
const { userDescription, colorMap, stylePrompt, themePrompt } = request.body as {
  userDescription: string; colorMap: Record<string, string>; stylePrompt: string; themePrompt: string;
};
const ai = await app.aiFactory.create();
const processedPrompt = await ai.processPrompt({ userDescription, colorMap: colorMap ?? {}, stylePrompt, themePrompt });
return { processedPrompt };
```

**`POST /api/generate/final-prompt`** — replace `ai.buildFinalPrompt(...)` with:

```ts
const ai = await app.aiFactory.create();
const fullPrompt = ai.buildFinalPrompt({ prompt: finalPrompt, outputSize });
```

**`POST /api/generate/image`** — replace `const ai = app.ai;` at the top of the handler with `const ai = await app.aiFactory.create();` and remove any module-level `const ai = app.ai;`.

Add a global error hook at the top of `generateRoutes`:

```ts
app.setErrorHandler((err, _req, reply) => {
  if (err instanceof ProvidersNotConfiguredError) {
    return reply.status(400).send({ error: 'ProvidersNotConfigured', missing: err.missing });
  }
  reply.send(err);
});
```

Note: because `setErrorHandler` is registered inside the `generateRoutes` plugin, Fastify scopes it to these routes. If your Fastify version encapsulates this correctly, proceed. Otherwise, move the handler to `server.ts`.

- [ ] **Step 4: Update `packages/backend/src/server.ts`**

Replace the block:

```ts
import { AIService } from './services/ai.service.js';
// ...
const ai = new AIService({
  textModel: config.ai.textModel,
  imageModel: config.ai.imageModel,
});
app.decorate('ai', ai);
```

with:

```ts
import { AiFactory } from './ai/factory.js';
// ...
const aiFactory = new AiFactory(prisma);
app.decorate('aiFactory', aiFactory);
```

Register the new settings routes:

```ts
import { settingsRoutes } from './routes/settings.js';
// ...
await app.register(settingsRoutes);
```

Remove the old `AIService` import entirely.

- [ ] **Step 5: Delete the old service**

```
rm packages/backend/src/services/ai.service.ts
```

- [ ] **Step 6: Run the full backend test suite**

```
pnpm --filter @embers/backend test
```

Expected: all tests PASS, including the two new `generate` tests and the existing `image-composer` tests.

- [ ] **Step 7: Commit**

```bash
git add packages/backend/src/routes/generate.ts \
        packages/backend/src/server.ts \
        packages/backend/src/services/ai.service.ts \
        packages/backend/tests/routes/generate.test.ts
git commit -m "feat(backend): replace AIService with AiFactory-backed DI in routes"
```

---

## Task 12: Frontend `settings.store`

**Files:**
- Create: `packages/frontend/src/stores/settings.store.ts`
- Modify: `packages/frontend/src/api/client.ts`

- [ ] **Step 1: Extend the API client**

Add to `packages/frontend/src/api/client.ts` (append inside the `api` object literal):

```ts
  // Settings
  getProviders: () =>
    request<Array<{
      id: string; label: string; kinds: ('text' | 'image')[];
      models: Array<{ id: string; label: string; kind: 'text' | 'image'; isDefault?: boolean }>;
      supportedOutputSizes: string[];
    }>>('/settings/ai/providers'),
  getSettings: () =>
    request<{
      active: {
        text: { providerId: string; model: string } | null;
        image: { providerId: string; model: string } | null;
      };
      credentials: Array<{ providerId: string; configured: boolean }>;
    }>('/settings/ai'),
  saveCredential: (providerId: string, apiKey: string) =>
    request<void>(`/settings/ai/credentials/${providerId}`, {
      method: 'PUT',
      body: JSON.stringify({ apiKey }),
    }),
  deleteCredential: (providerId: string) =>
    request<void>(`/settings/ai/credentials/${providerId}`, { method: 'DELETE' }),
  setActive: (payload: {
    text?: { providerId: string; model: string } | null;
    image?: { providerId: string; model: string } | null;
  }) =>
    request<void>('/settings/ai/active', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
```

- [ ] **Step 2: Create `packages/frontend/src/stores/settings.store.ts`**

```ts
import { create } from 'zustand';
import { api } from '../api/client.js';

export interface ProviderMetadata {
  id: string;
  label: string;
  kinds: ('text' | 'image')[];
  models: Array<{ id: string; label: string; kind: 'text' | 'image'; isDefault?: boolean }>;
  supportedOutputSizes: string[];
}

interface ActiveSelection {
  providerId: string;
  model: string;
}

interface SettingsState {
  providers: ProviderMetadata[];
  credentials: Record<string, boolean>;
  active: {
    text: ActiveSelection | null;
    image: ActiveSelection | null;
  };
  loaded: boolean;

  fetchAll: () => Promise<void>;
  saveCredential: (providerId: string, apiKey: string) => Promise<void>;
  removeCredential: (providerId: string) => Promise<void>;
  setActive: (kind: 'text' | 'image', providerId: string, model: string) => Promise<void>;
  isReadyToGenerate: () => boolean;
}

export const useSettingsStore = create<SettingsState>()((set, get) => ({
  providers: [],
  credentials: {},
  active: { text: null, image: null },
  loaded: false,

  fetchAll: async () => {
    const [providers, settings] = await Promise.all([api.getProviders(), api.getSettings()]);
    const credentials = Object.fromEntries(
      settings.credentials.map((c) => [c.providerId, c.configured]),
    );
    set({ providers, credentials, active: settings.active, loaded: true });
  },

  saveCredential: async (providerId, apiKey) => {
    await api.saveCredential(providerId, apiKey);
    set((s) => ({ credentials: { ...s.credentials, [providerId]: true } }));
  },

  removeCredential: async (providerId) => {
    await api.deleteCredential(providerId);
    set((s) => ({ credentials: { ...s.credentials, [providerId]: false } }));
  },

  setActive: async (kind, providerId, model) => {
    await api.setActive({ [kind]: { providerId, model } });
    set((s) => ({ active: { ...s.active, [kind]: { providerId, model } } }));
  },

  isReadyToGenerate: () => {
    const { active, credentials } = get();
    if (!active.text || !active.image) return false;
    if (!credentials[active.text.providerId]) return false;
    if (!credentials[active.image.providerId]) return false;
    return true;
  },
}));
```

- [ ] **Step 3: Type-check**

```
pnpm --filter @embers/frontend exec tsc --noEmit
```

Expected: no errors in the new files. (Existing errors from Task 5 about `geminiAspect` still present — fixed in Task 14.)

- [ ] **Step 4: Commit**

```bash
git add packages/frontend/src/api/client.ts packages/frontend/src/stores/settings.store.ts
git commit -m "feat(frontend): add settings API client and store"
```

---

## Task 13: `SettingsModal` and sub-components

**Files:**
- Create: `packages/frontend/src/components/SettingsModal.tsx`
- Create: `packages/frontend/src/components/ProviderCredentialField.tsx`
- Create: `packages/frontend/src/components/ProviderActiveSelect.tsx`

- [ ] **Step 1: Create `ProviderCredentialField.tsx`**

```tsx
import { useState } from 'react';

interface Props {
  providerLabel: string;
  configured: boolean;
  onSave: (apiKey: string) => Promise<void>;
  onRemove: () => Promise<void>;
}

export function ProviderCredentialField({ providerLabel, configured, onSave, onRemove }: Props) {
  const [editing, setEditing] = useState(!configured);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!value.trim()) return;
    setBusy(true);
    try {
      await onSave(value.trim());
      setValue('');
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await onRemove();
      setEditing(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="credential-row">
      <label>{providerLabel}</label>
      {editing ? (
        <div className="credential-edit">
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Paste API key"
            disabled={busy}
          />
          <button onClick={save} disabled={busy || !value.trim()}>Save</button>
          {configured && <button onClick={() => setEditing(false)} disabled={busy}>Cancel</button>}
        </div>
      ) : (
        <div className="credential-view">
          <span className="credential-masked">●●●●●●●● configured</span>
          <button onClick={() => setEditing(true)} disabled={busy}>Edit</button>
          <button onClick={remove} disabled={busy}>Remove</button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Create `ProviderActiveSelect.tsx`**

```tsx
import type { ProviderMetadata } from '../stores/settings.store.js';

interface Props {
  kind: 'text' | 'image';
  providers: ProviderMetadata[];
  credentials: Record<string, boolean>;
  value: { providerId: string; model: string } | null;
  onChange: (providerId: string, model: string) => void;
}

export function ProviderActiveSelect({ kind, providers, credentials, value, onChange }: Props) {
  const eligible = providers.filter((p) => p.kinds.includes(kind));
  const activeProvider = eligible.find((p) => p.id === value?.providerId);
  const eligibleModels = activeProvider?.models.filter((m) => m.kind === kind) ?? [];

  const pickProvider = (providerId: string) => {
    const provider = eligible.find((p) => p.id === providerId);
    if (!provider) return;
    const defaultModel = provider.models.find((m) => m.kind === kind && m.isDefault)
      ?? provider.models.find((m) => m.kind === kind);
    if (!defaultModel) return;
    onChange(providerId, defaultModel.id);
  };

  return (
    <div className="active-select">
      <label>Provider</label>
      <select
        value={value?.providerId ?? ''}
        onChange={(e) => pickProvider(e.target.value)}
      >
        <option value="" disabled>— choose —</option>
        {eligible.map((p) => (
          <option
            key={p.id}
            value={p.id}
            disabled={!credentials[p.id]}
            title={!credentials[p.id] ? 'Add API key first' : undefined}
          >
            {p.label}{!credentials[p.id] ? ' (no API key)' : ''}
          </option>
        ))}
      </select>

      <label>Model</label>
      <select
        value={value?.model ?? ''}
        onChange={(e) => value && onChange(value.providerId, e.target.value)}
        disabled={!value}
      >
        <option value="" disabled>— choose —</option>
        {eligibleModels.map((m) => (
          <option key={m.id} value={m.id}>{m.label}</option>
        ))}
      </select>

      {kind === 'image' && activeProvider && (
        <small className="supported-sizes">
          Supports: {activeProvider.supportedOutputSizes.join(', ')}
        </small>
      )}
    </div>
  );
}
```

- [ ] **Step 3: Create `SettingsModal.tsx`**

```tsx
import { useEffect } from 'react';
import { useSettingsStore } from '../stores/settings.store.js';
import { ProviderCredentialField } from './ProviderCredentialField.js';
import { ProviderActiveSelect } from './ProviderActiveSelect.js';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: Props) {
  const {
    providers, credentials, active, loaded,
    fetchAll, saveCredential, removeCredential, setActive,
  } = useSettingsStore();

  useEffect(() => {
    if (open && !loaded) void fetchAll();
  }, [open, loaded, fetchAll]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2>Settings</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </header>

        <section>
          <h3>API Credentials</h3>
          {providers.map((p) => (
            <ProviderCredentialField
              key={p.id}
              providerLabel={p.label}
              configured={credentials[p.id] ?? false}
              onSave={(apiKey) => saveCredential(p.id, apiKey)}
              onRemove={() => removeCredential(p.id)}
            />
          ))}
        </section>

        <section>
          <h3>Active Providers</h3>
          <div className="active-slot">
            <h4>Text (prompt processing)</h4>
            <ProviderActiveSelect
              kind="text"
              providers={providers}
              credentials={credentials}
              value={active.text}
              onChange={(providerId, model) => setActive('text', providerId, model)}
            />
          </div>
          <div className="active-slot">
            <h4>Image generation</h4>
            <ProviderActiveSelect
              kind="image"
              providers={providers}
              credentials={credentials}
              value={active.image}
              onChange={(providerId, model) => setActive('image', providerId, model)}
            />
          </div>
        </section>

        <footer className="modal-footer">
          <button onClick={onClose}>Close</button>
        </footer>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Type-check**

```
pnpm --filter @embers/frontend exec tsc --noEmit
```

Expected: no errors in the new files.

- [ ] **Step 5: Commit**

```bash
git add packages/frontend/src/components/SettingsModal.tsx \
        packages/frontend/src/components/ProviderCredentialField.tsx \
        packages/frontend/src/components/ProviderActiveSelect.tsx
git commit -m "feat(frontend): add SettingsModal and provider subcomponents"
```

---

## Task 14: Wire ⚙️ Settings button in topbar and update `generation.store`

**Files:**
- Modify: `packages/frontend/src/stores/settings.store.ts` (add `modalOpen` + `openModal`/`closeModal`)
- Modify: `packages/frontend/src/components/Toolbar.tsx` (⚙️ button in topbar)
- Modify: `packages/frontend/src/App.tsx` (render `SettingsModal`, fetch on mount)
- Modify: `packages/frontend/src/components/PromptEditor.tsx` (disable Generate, auto-open modal on error)
- Modify: `packages/frontend/src/components/AspectRatioSelector.tsx` (filter by active image provider)
- Modify: `packages/frontend/src/stores/generation.store.ts` (send raw `OutputSizeKey`)
- Modify: `packages/frontend/src/App.css` (append modal + settings-btn styles)

The generate button lives in `PromptEditor.tsx`; the topbar is `Toolbar.tsx`. Modal-open state is moved into `useSettingsStore` so that both the topbar and `PromptEditor` (and `SettingsModal` itself) can drive it without prop-drilling.

- [ ] **Step 1: Extend `settings.store.ts` with modal state**

At the top of the `SettingsState` interface add:

```ts
  modalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
```

In the store body add (after the other actions):

```ts
  modalOpen: false,
  openModal: () => set({ modalOpen: true }),
  closeModal: () => set({ modalOpen: false }),
```

- [ ] **Step 2: Update `generation.store.ts`** — send the raw `OutputSizeKey` instead of `geminiAspect`.

Open `packages/frontend/src/stores/generation.store.ts`. Inside `generateImage`, replace:

```ts
const size = OUTPUT_SIZES[outputSize];
const result = await api.generateImage({
  levelId: params.levelId,
  x: params.x, y: params.y,
  width: params.width, height: params.height,
  sketchImage: params.sketchImage,
  prompt: processedPrompt,
  outputSize: size.geminiAspect,
});
```

with:

```ts
const result = await api.generateImage({
  levelId: params.levelId,
  x: params.x, y: params.y,
  width: params.width, height: params.height,
  sketchImage: params.sketchImage,
  prompt: processedPrompt,
  outputSize,
});
```

Also remove the now-unused `OUTPUT_SIZES` import at the top of the file. Keep `OutputSizeKey` — it still types the `outputSize` field.

- [ ] **Step 3: Update `AspectRatioSelector.tsx`** — read active image provider's supported sizes.

Open `packages/frontend/src/components/AspectRatioSelector.tsx`. At the top, ensure `useEffect` is imported from React, and add:

```tsx
import { useSettingsStore } from '../stores/settings.store.js';
import type { OutputSizeKey } from '@embers/shared';
```

Inside the component, after existing hook calls, add:

```tsx
const activeImage = useSettingsStore((s) => s.active.image);
const providers = useSettingsStore((s) => s.providers);
const supported = activeImage
  ? (providers.find((p) => p.id === activeImage.providerId)?.supportedOutputSizes ?? []) as OutputSizeKey[]
  : [];

useEffect(() => {
  if (supported.length === 0) return;
  if (!supported.includes(outputSize)) {
    setOutputSize(supported[0]);
  }
}, [supported, outputSize, setOutputSize]);
```

Wrap the button render for each aspect-ratio key with `supported.includes(key)` so only compatible ones are shown. If `supported.length === 0` (no active image provider), fall back to showing all keys (the Generate button will be disabled anyway).

- [ ] **Step 4: Add ⚙️ Settings button to `Toolbar.tsx`**

Rewrite `packages/frontend/src/components/Toolbar.tsx`:

```tsx
import { useEditorStore } from '../stores/editor.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { useSettingsStore } from '../stores/settings.store.js';

export function Toolbar() {
  const zoom = useEditorStore((s) => s.zoom);
  const cursorWorldX = useEditorStore((s) => s.cursorWorldX);
  const cursorWorldY = useEditorStore((s) => s.cursorWorldY);
  const currentLevel = useLevelStore((s) => s.currentLevel);
  const openSettings = useSettingsStore((s) => s.openModal);

  return (
    <header className="top-toolbar">
      <span className="brand">Embers of Life</span>
      <span className="separator">|</span>
      <span>{currentLevel?.name ?? 'No level selected'}</span>
      <span style={{ flex: 1 }} />
      <span className="toolbar-info">Zoom: {Math.round(zoom * 100)}%</span>
      <span className="toolbar-info">x: {cursorWorldX}, y: {cursorWorldY}</span>
      <button className="settings-btn" onClick={openSettings} title="Settings">⚙️</button>
    </header>
  );
}
```

- [ ] **Step 5: Render `SettingsModal` and fetch on mount in `App.tsx`**

Open `packages/frontend/src/App.tsx`. Add imports:

```tsx
import { SettingsModal } from './components/SettingsModal.js';
import { useSettingsStore } from './stores/settings.store.js';
```

Inside the `App()` function, after existing hook declarations, add:

```tsx
const modalOpen = useSettingsStore((s) => s.modalOpen);
const closeSettings = useSettingsStore((s) => s.closeModal);

useEffect(() => {
  void useSettingsStore.getState().fetchAll();
}, []);
```

In the root-level JSX (inside `<div className="editor-layout">` but after `<SidePanel />`), add:

```tsx
<SettingsModal open={modalOpen} onClose={closeSettings} />
```

(`SettingsModal` already takes `open`/`onClose` per Task 13.)

- [ ] **Step 6: Disable Generate + auto-open modal on `ProvidersNotConfigured` in `PromptEditor.tsx`**

Open `packages/frontend/src/components/PromptEditor.tsx`. Add import:

```tsx
import { useSettingsStore } from '../stores/settings.store.js';
```

At the top of the component, add:

```tsx
const ready = useSettingsStore((s) => s.isReadyToGenerate());
const openSettings = useSettingsStore((s) => s.openModal);
```

Modify `handleGenerate` to catch the error and open the modal:

```tsx
const handleGenerate = async () => {
  if (!selectedArea || !currentLevel) return;
  const sketchImage = await exportSketch();
  try {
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
  } catch (err) {
    if (err instanceof Error && err.message.includes('ProvidersNotConfigured')) {
      openSettings();
      return;
    }
    throw err;
  }
};
```

Modify the generate button's `disabled` to also check `ready`:

```tsx
<button className="prompt-btn generate-btn" onClick={handleGenerate}
  disabled={!userDescription || !selectedArea || isBusy || !currentLevel || !ready}
  title={!ready ? 'Configure an AI provider in Settings' : undefined}>
  {generateLabel}
</button>
```

- [ ] **Step 7: Append modal + settings-btn styles to `App.css`**

```css
.modal-backdrop {
  position: fixed; inset: 0; background: rgba(0, 0, 0, 0.5);
  display: flex; align-items: center; justify-content: center; z-index: 1000;
}
.modal {
  background: #1e1e1e; color: #eee; padding: 24px; border-radius: 8px;
  min-width: 480px; max-width: 640px; max-height: 80vh; overflow-y: auto;
}
.modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.modal-close { background: transparent; color: #eee; font-size: 24px; border: none; cursor: pointer; }
.modal-footer { display: flex; justify-content: flex-end; margin-top: 16px; }
.modal section { margin-bottom: 20px; }
.modal h3 { margin-bottom: 8px; border-bottom: 1px solid #333; padding-bottom: 4px; }
.credential-row { display: grid; grid-template-columns: 120px 1fr; align-items: center; gap: 8px; margin-bottom: 8px; }
.credential-edit, .credential-view { display: flex; gap: 6px; align-items: center; }
.credential-edit input { flex: 1; padding: 6px 8px; }
.active-slot { margin-bottom: 16px; }
.active-select { display: grid; grid-template-columns: auto 1fr auto 1fr; gap: 8px; align-items: center; }
.active-select select { padding: 4px 6px; }
.supported-sizes { grid-column: 1 / -1; color: #888; font-size: 12px; }
.settings-btn { font-size: 20px; background: transparent; border: 1px solid #444; padding: 4px 10px; border-radius: 4px; cursor: pointer; margin-left: 8px; }
```

- [ ] **Step 8: Build the frontend**

```
pnpm --filter @embers/frontend build
```

Expected: clean build with no TypeScript errors. All remaining `geminiAspect` references are gone.

- [ ] **Step 9: Manually smoke-test**

Start the stack:

```
docker-compose up -d postgres minio
pnpm --filter @embers/backend dev    # separate terminal
pnpm --filter @embers/frontend dev   # separate terminal
```

Open the frontend, click ⚙️. Confirm: modal opens, fetches providers, shows two rows of credentials. Paste a dummy Gemini key → configured. Close. Reopen and verify state persisted. Set active text+image. Check `/api/settings/ai` via curl — active selection is present.

- [ ] **Step 10: Commit**

```bash
git add packages/frontend/src/App.tsx \
        packages/frontend/src/App.css \
        packages/frontend/src/stores/generation.store.ts \
        packages/frontend/src/stores/settings.store.ts \
        packages/frontend/src/components/Toolbar.tsx \
        packages/frontend/src/components/PromptEditor.tsx \
        packages/frontend/src/components/AspectRatioSelector.tsx
git commit -m "feat(frontend): add Settings button, filter aspect ratios by active provider"
```

---

## Task 15: Docker-compose + final cleanup

**Files:**
- Modify: `docker-compose.yml`
- Modify: any CI / dev scripts that reference the removed env vars (likely none)

- [ ] **Step 1: Update `docker-compose.yml`**

In the `backend` service's `environment` block, replace:

```yaml
      GOOGLE_GENERATIVE_AI_API_KEY: ${GOOGLE_GENERATIVE_AI_API_KEY:-placeholder}
      TEXT_MODEL: ${TEXT_MODEL:-gemini-2.5-flash}
      IMAGE_MODEL: ${IMAGE_MODEL:-gemini-3.1-flash-image-preview}
```

with:

```yaml
      SETTINGS_ENCRYPTION_KEY: ${SETTINGS_ENCRYPTION_KEY:?SETTINGS_ENCRYPTION_KEY is required - generate with: openssl rand -base64 32}
```

The `:?` form causes `docker-compose up` to fail fast with a helpful message if the var is not set.

- [ ] **Step 2: Verify developer docs** — scan the repo for leftover references to the removed env vars.

```
grep -r "GOOGLE_GENERATIVE_AI_API_KEY\|TEXT_MODEL\|IMAGE_MODEL" . --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist --exclude-dir=.turbo
```

Expected: only hits inside the new spec / plan docs (fine) or inside the completed migration (fine). If any live code still references them, remove.

- [ ] **Step 3: Run the full test suite end-to-end**

```
pnpm --filter @embers/backend test
pnpm --filter @embers/frontend build
```

Expected: all green.

- [ ] **Step 4: Manual end-to-end smoke test**

1. `docker-compose down -v` (clean state).
2. Generate `SETTINGS_ENCRYPTION_KEY` and put into `.env`.
3. `docker-compose up --build` — containers come up without missing-env errors.
4. Open frontend → ⚙️ Settings → paste real Gemini key → set active text+image to Gemini's defaults → close.
5. In editor, draw a sketch region and generate — image appears.
6. Back to Settings → add OpenAI key → switch image provider to OpenAI `gpt-image-2`. Note that `AspectRatioSelector` now shows only 1:1, 3:2, 2:3. Generate again — OpenAI-produced image appears.
7. Delete OpenAI credential in Settings → Generate button becomes disabled.

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml
git commit -m "chore(infra): require SETTINGS_ENCRYPTION_KEY and drop legacy AI env vars"
```

---

## Final sanity check

After all tasks:

- [ ] All commits push cleanly to the feature branch.
- [ ] `pnpm --filter @embers/backend test` → green.
- [ ] `pnpm --filter @embers/frontend build` → green.
- [ ] `docker-compose up --build` on a clean `.env` (with only the encryption key + DB/MinIO creds) starts all services.
- [ ] End-to-end smoke test passes (generate with Gemini, switch to OpenAI, generate again, both produce tiles in the editor).
- [ ] `grep` finds no residue of `GOOGLE_GENERATIVE_AI_API_KEY`, `TEXT_MODEL`, or `IMAGE_MODEL` in live code.
