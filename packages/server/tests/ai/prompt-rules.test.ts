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
