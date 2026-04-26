# Glim — AI Providers (BYOK)

Glim ships with no default AI keys. Self-hosters bring their own.

## How configuration works

1. The server starts. It requires a `SETTINGS_ENCRYPTION_KEY` in `.env` — a 32-byte value, base64-encoded. Generate one with `openssl rand -base64 32`.
2. Open the editor in a browser, click the gear icon (top-right), open the Settings panel.
3. Enter your API key for one or more providers (currently OpenAI and Google Gemini are supported). The keys are encrypted with AES-256-GCM using `SETTINGS_ENCRYPTION_KEY` and stored in the `AiProviderCredential` table.
4. Pick which provider+model handles text-prompt processing and which handles image generation. The two are independent — for example, you can use Gemini for text and OpenAI's `gpt-image-2` for images.
5. Generate a tile in the editor. The active providers are used.

## What gets sent where

- Text-prompt processing: the user's free-text description, the level's `stylePrompt` and `themePrompt`, and a color map. The provider returns a refined prompt.
- Image generation: the refined prompt + size + optional sketch. The provider returns image bytes that are post-processed by `image-composer.service.ts` (sharp) and uploaded to MinIO.

No traffic is proxied through any servers operated by Glim's maintainers. All AI calls go directly from the self-hosted server to the provider's API.

## Adding a new provider

Each provider is a folder under `packages/server/src/ai/providers/<name>/` with an `index.ts` that registers metadata (id, label, supported sizes, models) and `text-provider.ts` / `image-provider.ts` implementations. See the existing OpenAI and Gemini modules for the contract. The factory + registry handle the rest — registering a new module requires no changes outside that folder.

## Master key rotation

Currently unsupported. Changing `SETTINGS_ENCRYPTION_KEY` invalidates every stored credential. To rotate: empty the `AiProviderCredential` table, change the key, and re-enter credentials in the Settings UI.
