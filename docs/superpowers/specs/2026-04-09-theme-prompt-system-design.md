# Theme Prompt System Design

## Summary

Expand the prompt system by adding a **Theme** field (biome description) between Style and Scene. Merge the two-button flow (Process + Generate) into a single "Generate image" button that chains AI prompt processing and image generation.

## Context

Currently the prompt system has:
- **Style** (persisted to Level) — visual art style
- **Description** (frontend state only) — user's scene description
- **Sketch Color Meanings** (frontend state only)

Two buttons: "Process prompt" (optional AI refinement) → "Generate image" (with fallback if not processed).

## Design

### Data Model

Add `themePrompt` to Level:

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

Shared types updated accordingly:
- `Level` interface: add `themePrompt: string`
- `CreateLevelDto` / `UpdateLevelDto`: add `themePrompt?: string`
- `ProcessPromptDto`: add `themePrompt: string`

### Frontend UI (PromptEditor)

Sections top-to-bottom:
1. **Style Prompt** (blue label) — textarea, debounce save to DB
2. **Theme** (emerald/green label) — textarea, debounce save to DB (same mechanism as Style)
3. **Scene** (cyan label, renamed from "Your description") — textarea, generation store state (not persisted)
4. **Sketch Color Meanings** (purple label) — color mapping inputs (unchanged)

Single button: **"Generate image"** — replaces both "Process prompt" and old "Generate image".

Processed prompt textarea shown after generation as readonly for transparency (what was sent to AI).

### Single-Button Flow

When "Generate image" is clicked:

1. Call `processPrompt({ stylePrompt, themePrompt, scene, colorMap })` — AI builds optimized prompt
2. Display `processedPrompt` in textarea (informational)
3. Immediately call `generateImage()` with the processedPrompt

Button disabled when: `!userDescription || !selectedArea || isGeneratingImage`

Status shown in two phases: "Processing prompt..." → "Generating image..."

No fallback. AI prompt processing is always required.

### AI Prompt Processing

**Endpoint:** `POST /api/generate/prompt`

**Input from frontend (sent as user message with XML tags):**
```xml
<style>hand-painted 2D platformer, warm earth tones, soft lighting</style>
<theme>dark underground catacombs with ancient stone walls and flickering torches</theme>
<scene>a narrow bridge over a lava lake, spider webs hanging from the ceiling above</scene>
<sketch-colors>#22c55e = stone platform, #ef4444 = lava, #ffffff = empty space</sketch-colors>
```

**System prompt for AI prompt engineer:**

```
You are a prompt engineer specializing in 2D side-scrolling platformer art generation for Google Gemini image model.

INPUT: You receive four XML-tagged sections:
- <style>: The visual art style. This is a high-priority anchor — preserve these exact phrases in your output. Do not rephrase or omit style descriptors unless they conflict or repeat.
- <theme>: The biome/environment. This is a high-priority anchor — preserve the core theme description closely. Only rephrase for flow, never change meaning.
- <scene>: The specific scene to depict. Transform this into vivid visual description.
- <sketch-colors>: Hex-to-meaning mapping for the color-coded sketch image that will be sent alongside the prompt. You MUST include these mappings EXACTLY as provided at the end of your output in the format: "Sketch color meanings: #hex = description, #hex = description". Do NOT alter hex values, do NOT change color descriptions, do NOT omit any color. The image model receives the sketch image and needs this legend to interpret it correctly.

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
11. Do NOT mention game mechanics, player actions, or UI elements.

GOOD OUTPUT: "A narrow stone bridge spans a bubbling lava lake deep in ancient catacombs. Spider webs drape from the vaulted ceiling above. Crumbling stone walls with carved runes line both sides, lit by the orange glow of lava below and faint torchlight from alcoves. Hand-painted 2D platformer style, warm earth tones, soft diffused lighting. No text, no watermarks, no extra elements.
Sketch color meanings: #22c55e = stone platform, #ef4444 = lava, #ffffff = empty space"

BAD OUTPUT: "Generate a bridge over lava. Use warm colors. The style should be hand-painted."
```

### Scene Continuation

When overlapping tiles exist (handled in `generateImage` route, unchanged):
```
The input image shows existing artwork. Generate new content that seamlessly continues the existing scene. Match the exact same art style, color palette, lighting direction, and level of detail.
```

This is appended to the processedPrompt at the backend level, not by the AI prompt engineer.

### Files to Modify

**Backend:**
- `prisma/schema.prisma` — add `themePrompt` to Level
- `src/services/ai.service.ts` — update `ProcessPromptParams`, rewrite system prompt, build XML user message
- `src/routes/generate.ts` — accept `themePrompt` in `/api/generate/prompt`

**Shared:**
- `src/types/level.ts` — add `themePrompt`
- `src/dto/levels.ts` — add `themePrompt` to DTOs
- `src/dto/generate.ts` — add `themePrompt` to `ProcessPromptDto`

**Frontend:**
- `src/stores/generation.store.ts` — remove fallback logic, chain processPrompt+generateImage, two-phase status
- `src/components/PromptEditor.tsx` — add Theme textarea, remove "Process prompt" button, rename "Your description" to "Scene"

**Migration:**
- New Prisma migration for `themePrompt` column
