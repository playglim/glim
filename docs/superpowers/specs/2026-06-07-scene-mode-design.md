# Scene Mode: Playable vs Decoration

Date: 2026-06-07
Status: approved

## Problem

Generated scenes are only playable when the user explicitly describes platformer
structure (ground, platforms) in the prompt. Users should not have to know this.
At the same time, users sometimes intentionally generate decorative content
(backdrops, props) and must not be blocked or second-guessed.

## Decision

An explicit scene mode toggle in the prompt editor: **Playable scene** (default)
or **Decoration**. In playable mode the prompt-processing LLM is instructed to
ensure the scene contains readable walkable structure. In decoration mode the
behavior is exactly today's. No LLM-based detection, no confirmation dialogs,
no post-generation image analysis.

Augmentation strength is minimal: ensure visible solid surfaces (ground, ledges,
platforms) distinct from the background. No traversability or level-design
reasoning. Structural elements are described as scenery, never as game
mechanics — the existing "no game mechanics" rule stays in both modes.

The toggle is editor session state. It resets to playable on editor load and is
not persisted to the database or the level.

## Design

### Shared type

`packages/shared`: export `type SceneMode = 'playable' | 'decoration'` and
`const SCENE_MODES` from the package root, alongside existing keys like
`OutputSizeKey`.

### Server

- `packages/server/src/ai/types.ts`
  - `ProcessPromptParams` gains required `sceneMode: SceneMode`.
  - `ImageProvider.getPromptEngineeringRules(sceneMode: SceneMode): string`
    (signature change, hard cutover — no default parameter).
- `packages/server/src/ai/providers/gemini/prompt-rules.ts` and
  `packages/server/src/ai/providers/openai/prompt-rules.ts`
  - Replace the exported const with
    `buildPromptRules(sceneMode: SceneMode): string`.
  - For `playable`, one additional OUTPUT RULE is inserted (provider-appropriate
    wording, same intent):

    > The scene is a traversable side-scrolling environment. It MUST include
    > clearly readable solid surfaces — ground, ledges, rock shelves, walkways,
    > or floating platforms — depicted as physical parts of the scenery,
    > visually distinct from the background. If the scene description lacks
    > them, add fitting ones that match the theme. Describe them as scenery,
    > never as game mechanics.

  - For `decoration`, output is byte-identical to today's rules.
  - The final "Do NOT mention game mechanics" rule remains in both modes.
- `packages/server/src/ai/service.ts`
  - `processPrompt` passes `params.sceneMode` to
    `imageProvider.getPromptEngineeringRules(...)`.
- `packages/server/src/routes/generate.ts`
  - `/api/generate/prompt` body schema: `sceneMode` required,
    `enum: ['playable', 'decoration']`. Route forwards it to
    `ai.processPrompt`.

### Editor web

- `packages/editor-web/src/stores/generation.store.ts`
  - State: `sceneMode: SceneMode` (initial `'playable'`), `setSceneMode`.
  - `generateImage` phase 1 sends `sceneMode` to `api.processPrompt`.
- `packages/editor-web/src/api/client.ts`
  - `processPrompt` payload gains `sceneMode: SceneMode`.
- `packages/editor-web/src/components/PromptEditor.tsx`
  - Segmented two-option control in the Scene section label row:
    `Playable scene | Decoration`, bound to the store.
  - When Decoration is selected, a hint below the control:
    "Generates visual content without enforcing walkable surfaces."
  - Styling follows existing editor patterns (CSS classes in the editor-web
    stylesheet, no new dependencies).

### Out of scope

- No detection of "is this prompt platformer-shaped".
- No persistence of mode per level or per tile.
- No changes to `/api/generate/image`, export, or collision handling.

## Testing

- `packages/server/tests/routes/generate.test.ts`
  - `/api/generate/prompt` returns 400 when `sceneMode` is missing or invalid.
  - `sceneMode` reaches the AI service (existing mock pattern).
- New unit tests for `buildPromptRules` (both providers):
  - `playable` output contains the structural-surfaces rule.
  - `decoration` output equals the previous rules text and does not contain it.
- Editor-web: follow existing test conventions if component/store tests exist;
  otherwise no new test infrastructure.
