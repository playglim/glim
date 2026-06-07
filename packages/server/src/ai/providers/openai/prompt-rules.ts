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
  // insert after the visual-anchors rule (index 3), before the language rule (index 4)
  if (sceneMode === 'playable') rules.splice(4, 0, PLAYABLE_RULE);
  return `${HEADER}\n\nOUTPUT RULES:\n${rules.map((rule, i) => `${i + 1}. ${rule}`).join('\n')}`;
}
