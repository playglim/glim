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
  // insert after the scene-creativity rule (index 3), before the language rule (index 4)
  if (sceneMode === 'playable') rules.splice(4, 0, PLAYABLE_RULE);
  return `${HEADER}\n\nOUTPUT RULES:\n${rules.map((rule, i) => `${i + 1}. ${rule}`).join('\n')}`;
}
