# AI Provider Modules — Design Spec

**Date:** 2026-04-24
**Status:** Approved for implementation planning

## Problem

The backend currently has a single `AIService` (`packages/backend/src/services/ai.service.ts`) hard-wired to Google Gemini via `@ai-sdk/google`. Models and the API key are configured through env vars (`GOOGLE_GENERATIVE_AI_API_KEY`, `TEXT_MODEL`, `IMAGE_MODEL`). Adding a new provider requires editing the service directly; switching providers requires a container restart.

We want:

1. Integration with Gemini extracted into a self-contained module so that new providers can be added by dropping in a new module.
2. OpenAI's `gpt-image-2` (released 2026-04-21, available via the API and the Responses API) added as the second module.
3. In-app configuration: users manage API keys and choose the active text/image providers and models via a Settings panel. No `.env` editing for day-to-day changes.
4. API keys encrypted at rest in the database with a master key held in `.env`.
5. Independent text and image slots — the user can combine, for example, Gemini for text-prompt processing with OpenAI for image generation.
6. The prompt-engineering system prompt (rules for how the user description is turned into the final image prompt) belongs to the **image** provider, because those rules depend on the image model's expectations. The text provider just executes.
7. Each image provider declares which aspect ratios it supports; the UI shows only those.
8. No backwards compatibility with the env-based configuration — hard cutover.

## Non-goals

- Master-key rotation (documented as out of scope; changing `SETTINGS_ENCRYPTION_KEY` invalidates stored credentials).
- Audit logging of Settings changes.
- Multiple credentials per provider (e.g. two OpenAI accounts).
- Automatic fallback between providers on API failure.

## Architecture

### Backend: provider modules

New directory `packages/backend/src/ai/`:

```
packages/backend/src/ai/
├── types.ts                   # TextProvider, ImageProvider, ProviderModule interfaces
├── registry.ts                # id → ProviderModule lookup (Gemini + OpenAI registered)
├── service.ts                 # AIService façade
├── factory.ts                 # AiFactory — builds AIService from active DB config + credentials
├── crypto.ts                  # AES-256-GCM encrypt/decrypt with SETTINGS_ENCRYPTION_KEY
└── providers/
    ├── gemini/
    │   ├── index.ts            # ProviderModule metadata (id, label, models, sizes)
    │   ├── text-provider.ts    # GeminiTextProvider
    │   ├── image-provider.ts   # GeminiImageProvider
    │   └── prompt-rules.ts     # System prompt tuned for Gemini
    └── openai/
        ├── index.ts
        ├── text-provider.ts
        ├── image-provider.ts
        └── prompt-rules.ts
```

#### Interfaces (`ai/types.ts`)

```ts
export interface TextProvider {
  generateText(params: { system: string; user: string }): Promise<string>;
}

export interface ImageProvider {
  generateImage(params: {
    prompt: string;
    inputImage?: Buffer;
    outputSize: OutputSizeKey;   // shared key — provider maps internally
  }): Promise<Buffer>;

  getPromptEngineeringRules(): string;  // system prompt for processPrompt
}

export type ProviderKind = 'text' | 'image';

export interface ProviderModule {
  id: string;                              // 'gemini' | 'openai'
  label: string;                           // 'Google Gemini' | 'OpenAI'
  kinds: ProviderKind[];                   // ['text', 'image']
  models: Array<{
    id: string;                            // e.g. 'gemini-2.5-flash'
    label: string;                         // display name
    kind: ProviderKind;
    isDefault?: boolean;
  }>;
  supportedOutputSizes: OutputSizeKey[];   // only for image models
  createTextProvider(config: { apiKey: string; model: string }): TextProvider;
  createImageProvider(config: { apiKey: string; model: string }): ImageProvider;
}
```

#### AIService façade (`ai/service.ts`)

Thin composition root — does no I/O itself, only orchestrates text + image providers.

```ts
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

  async generateImage(params: GenerateImageParams): Promise<Buffer> {
    return this.imageProvider.generateImage(params);
  }

  buildFinalPrompt(params: GenerateImageParams): string {
    return `${params.prompt}\n\nNo text, no watermarks, no extra elements.`;
  }
}
```

The `buildUserMessage` helper (moved out of the old `ai.service.ts`) assembles the XML-tagged message from `userDescription`, `stylePrompt`, `themePrompt`, and `colorMap`.

#### AiFactory (`ai/factory.ts`)

Constructs an `AIService` on demand from the current active settings and credentials. Short-lived in-memory cache (60 s TTL) so `/api/generate` does not hit the DB on every request. Cache is invalidated explicitly by the settings routes after every mutation.

```ts
class AiFactory {
  constructor(private readonly prisma: PrismaClient, private readonly registry: Registry) {}

  async create(): Promise<AIService> {
    // 1. Read AiSettings row (singleton id=1).
    // 2. If text or image is unset → throw ProvidersNotConfiguredError.
    // 3. Read AiProviderCredential rows for both providers.
    // 4. If any credential missing → throw ProvidersNotConfiguredError.
    // 5. Decrypt api keys.
    // 6. Look up ProviderModule in registry, call create*Provider(...).
    // 7. Return new AIService(textProvider, imageProvider).
  }

  invalidate(): void { /* clears cache */ }
}
```

`ProvidersNotConfiguredError` is a typed error translated to HTTP `400 ProvidersNotConfigured` in the generate routes.

#### Crypto (`ai/crypto.ts`)

- Algorithm: AES-256-GCM.
- Master key: `SETTINGS_ENCRYPTION_KEY` from env — 32 bytes, base64-encoded. Decoded once at process start. **Fail-fast** if missing or malformed.
- Per-write random IV (12 bytes).
- Auth tag (16 bytes) validated on decrypt; any tampering throws.
- Two exported functions:

```ts
export function encrypt(plaintext: string): { ciphertext: Buffer; iv: Buffer; authTag: Buffer };
export function decrypt(ciphertext: Buffer, iv: Buffer, authTag: Buffer): string;
```

Decrypted plaintext lives only in memory for the duration of one request.

### Data model (Prisma)

Two new tables:

```prisma
// Credentials — one row per provider (single tenant per provider type).
// A provider's API key is shared across its text and image models
// (e.g. OpenAI uses the same account for gpt-5.4 and gpt-image-2).
model AiProviderCredential {
  providerId       String   @id            // 'gemini' | 'openai'
  apiKeyCiphertext Bytes
  apiKeyIv         Bytes
  apiKeyAuthTag    Bytes
  updatedAt        DateTime @updatedAt
}

// Active selection — singleton row (id=1). Holds which provider and
// which model is active for each slot. Null = not configured yet.
model AiSettings {
  id               Int      @id @default(1)
  textProviderId   String?
  textModel        String?
  imageProviderId  String?
  imageModel       String?
  updatedAt        DateTime @updatedAt
}
```

New Prisma migration: `prisma/migrations/<timestamp>_ai_settings/migration.sql` creates both tables. No data migration — the env-based config is not carried over.

### HTTP API

New routes file `packages/backend/src/routes/settings.ts`. All payloads are JSON.

| Method | Path                                             | Body / returns                                                                                                                                                                                            |
| ------ | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/settings/ai/providers`                     | Registry metadata. Array of `{ id, label, kinds, models, supportedOutputSizes }`. Static — does not read DB.                                                                                              |
| GET    | `/api/settings/ai`                               | `{ active: { text, image }, credentials: [{ providerId, configured: boolean }] }`. Ciphertext is **never** included.                                                                                      |
| PUT    | `/api/settings/ai/active`                        | `{ text?: { providerId, model } \| null, image?: { providerId, model } \| null }`. Validates providerId + model against registry. Invalidates `AiFactory` cache.                                          |
| PUT    | `/api/settings/ai/credentials/:providerId`       | `{ apiKey: string }`. Encrypts and upserts. Invalidates cache.                                                                                                                                            |
| DELETE | `/api/settings/ai/credentials/:providerId`       | Removes the credential. Invalidates cache.                                                                                                                                                                |

Errors:

- `400 ProvidersNotConfigured` — returned by `/api/generate/prompt` and `/api/generate/image` when either active slot is unset or lacks a credential. Body: `{ error: 'ProvidersNotConfigured', missing: ['text' | 'image' | 'credential:<providerId>'] }`.
- `400 InvalidProvider` / `400 InvalidModel` — validation errors on PUT `/active`.

### Generate routes

`packages/backend/src/routes/generate.ts` no longer reads `app.ai`. Instead:

```ts
const aiFactory = app.aiFactory;
// ...
const ai = await aiFactory.create();  // throws ProvidersNotConfiguredError → 400
await ai.processPrompt(...);
await ai.generateImage(...);
```

`server.ts` decorates the Fastify instance with `aiFactory` (not `ai`) and removes the `AIService` construction block. The `storage` and `imageComposer` decorators stay.

### Shared package changes

`packages/shared/src/constants/aspect-ratios.ts`:

- Remove `geminiAspect` and `apiSize` from each `OUTPUT_SIZES` entry — they were Gemini-specific.
- Keep `width`, `height`, `label`. Used only for canvas and UI sizing.
- `OutputSizeKey` stays — it is the shared contract between frontend selection and provider modules.

Each provider maps `OutputSizeKey` to its native API format internally:

```ts
// gemini/image-provider.ts
const toGeminiAspectRatio = (key: OutputSizeKey) => key;   // identity

// openai/image-provider.ts
const toOpenAiSize = (key: OutputSizeKey) =>
  ({ '1:1': '1024x1024', '3:2': '1536x1024', '2:3': '1024x1536' } as const)[key] ?? '1024x1024';
```

Provider `supportedOutputSizes`:

- Gemini: `['16:9', '3:2', '4:3', '1:1', '3:4', '2:3', '9:16', '21:9']`
- OpenAI (`gpt-image-2`): `['3:2', '1:1', '2:3']`

### Frontend

#### New components

```
packages/frontend/src/components/
├── SettingsModal.tsx
├── ProviderCredentialField.tsx
└── ProviderActiveSelect.tsx
```

```
packages/frontend/src/stores/
└── settings.store.ts
```

`settings.store.ts`:

```ts
interface SettingsState {
  providers: ProviderMetadata[];              // from GET /api/settings/ai/providers
  credentials: Record<string, boolean>;       // providerId → configured
  active: {
    text:  { providerId: string; model: string } | null;
    image: { providerId: string; model: string } | null;
  };

  fetchAll(): Promise<void>;
  saveCredential(providerId: string, apiKey: string): Promise<void>;
  removeCredential(providerId: string): Promise<void>;
  setActive(kind: 'text' | 'image', providerId: string, model: string): Promise<void>;
}
```

`SettingsModal` UX:

- **API Credentials** section — one row per provider from `providers`. Shows either `●●●● configured  [Edit] [Remove]` or an empty password input with `[Save]`. `[Edit]` reveals a fresh empty input; the plaintext key never leaves the backend.
- **Active Providers** section — two rows: Text (prompt processing) and Image (generation). Each has a provider dropdown and a model dropdown filtered to `kind`. Providers without a credential appear disabled with tooltip "Add API key first". Image row additionally shows the provider's supported ratios as a hint.
- Entry point: ⚙️ icon in the topbar (added to `App.tsx` next to `LevelManager`).

#### AspectRatioSelector

Reads `settings.active.image.providerId`, looks up `providers[id].supportedOutputSizes`, renders only those buttons. Others are hidden (not disabled) to avoid visual clutter.

#### generation.store

`outputSize` stays as `OutputSizeKey`. The mapping previously done on the frontend (`size.geminiAspect`) is removed; the raw key is sent to the backend.

When `settings.store.setActive('image', ...)` changes the image provider and the current `generation.store.outputSize` is not in the new provider's `supportedOutputSizes`, `settings.store` calls `generation.store.setOutputSize(supported[0])` so the user is never left with an invalid selection.

#### Not-configured state

- `Generate` button is disabled whenever `settings.active.image === null`, the image provider has no credential, or the text slot is similarly unconfigured. Tooltip: "Configure an AI provider in Settings".
- If the backend returns `400 ProvidersNotConfigured`, the frontend auto-opens `SettingsModal`.

### Image composer and edge blending

Unchanged. `ImageComposerService.compose` runs before the provider call; `blendEdges` runs after. `inputImage: Buffer` is provider-agnostic — both Gemini and `gpt-image-2` accept raster input.

### Dependencies

Add to `packages/backend/package.json`:

- `@ai-sdk/openai` (compatible with `ai ^6`)

### Docker / env

`docker-compose.yml` — remove:

- `GOOGLE_GENERATIVE_AI_API_KEY`
- `TEXT_MODEL`
- `IMAGE_MODEL`

Add:

- `SETTINGS_ENCRYPTION_KEY: ${SETTINGS_ENCRYPTION_KEY}` (no default — container fails fast if unset)

`.env.example` — mirror the same change and add a comment showing how to generate the key (`openssl rand -base64 32`).

## Error handling

| Error                           | HTTP | Surface                                                                                       |
| ------------------------------- | ---- | --------------------------------------------------------------------------------------------- |
| Missing `SETTINGS_ENCRYPTION_KEY` | —    | Backend fails to start (clear log message, container exits)                                   |
| Bad ciphertext / auth tag       | 500  | Logged; settings endpoint surfaces `CredentialCorrupted` so UI can prompt re-entry            |
| Providers not configured        | 400  | `ProvidersNotConfigured` with missing-slot details → frontend opens Settings                  |
| Invalid providerId / model      | 400  | Returned from PUT `/active`                                                                   |
| Upstream AI error               | 502  | Passed through from provider; message preserved                                               |

## Testing

New tests under `packages/backend/tests/`:

1. `ai/crypto.test.ts` — encrypt/decrypt round-trip; unique IVs; tamper detection; startup fail-fast on bad key.
2. `ai/registry.test.ts` — every provider has id/label/kinds/models; every image provider's sizes are valid `OutputSizeKey`; `registry.create*Provider` rejects unknown provider or model.
3. `routes/settings.test.ts` — full CRUD against real Postgres (via existing `tests/global-setup.ts`); ciphertext never appears in responses; active-provider validation works.
4. `routes/generate.test.ts` — with provider modules mocked: happy path; `400 ProvidersNotConfigured` when slot unset; `400` when credential missing.

Existing `image-composer.service.test.ts` stays untouched.

## Rollout plan

1. Stop the running `docker-compose` stack.
2. Pull the feature branch.
3. Generate a master key locally: `openssl rand -base64 32` → add as `SETTINGS_ENCRYPTION_KEY` in `.env`.
4. Remove the now-unused `GOOGLE_GENERATIVE_AI_API_KEY`, `TEXT_MODEL`, `IMAGE_MODEL` lines from `.env`.
5. `docker-compose up --build` — Prisma runs the new migration; backend starts with an empty `AiSettings` row.
6. Open the editor → ⚙️ Settings → paste the Gemini key (and optionally the OpenAI key) → pick providers and models → Save.
7. Generate as normal.

## File checklist

**New (backend):**

- `src/ai/types.ts`
- `src/ai/registry.ts`
- `src/ai/service.ts`
- `src/ai/factory.ts`
- `src/ai/crypto.ts`
- `src/ai/providers/gemini/{index,text-provider,image-provider,prompt-rules}.ts`
- `src/ai/providers/openai/{index,text-provider,image-provider,prompt-rules}.ts`
- `src/routes/settings.ts`
- `prisma/migrations/<ts>_ai_settings/migration.sql`
- `tests/ai/crypto.test.ts`
- `tests/ai/registry.test.ts`
- `tests/routes/settings.test.ts`
- `tests/routes/generate.test.ts`

**New (frontend):**

- `src/components/SettingsModal.tsx`
- `src/components/ProviderCredentialField.tsx`
- `src/components/ProviderActiveSelect.tsx`
- `src/stores/settings.store.ts`

**Removed:**

- `packages/backend/src/services/ai.service.ts`

**Modified (backend):**

- `src/server.ts` — decorate `aiFactory` instead of `ai`; register `settings.ts` routes.
- `src/routes/generate.ts` — use `app.aiFactory.create()`.
- `src/types.d.ts` — replace `ai: AIService` with `aiFactory: AiFactory`.
- `src/config.ts` — drop `ai.textModel`/`ai.imageModel`; add `settingsEncryptionKey`.
- `prisma/schema.prisma` — add `AiProviderCredential` and `AiSettings`.
- `package.json` — add `@ai-sdk/openai`.

**Modified (frontend):**

- `src/App.tsx` — add ⚙️ Settings icon and modal wiring.
- `src/components/AspectRatioSelector.tsx` — filter by active image provider.
- `src/stores/generation.store.ts` — send raw `outputSize` key.

**Modified (shared):**

- `src/constants/aspect-ratios.ts` — drop `geminiAspect` and `apiSize` fields.

**Modified (infra):**

- `docker-compose.yml` — swap env vars as described above.
- `.env.example` — same.
