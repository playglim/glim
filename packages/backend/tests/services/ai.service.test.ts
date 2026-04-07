import { describe, it, expect, vi } from 'vitest';
import { AIService } from '../../src/services/ai.service.js';

vi.mock('ai', () => ({
  generateText: vi.fn().mockImplementation(async (opts: any) => {
    // If requesting IMAGE modality → return mock image file
    if (opts.providerOptions?.google?.responseModalities?.includes('IMAGE')) {
      return {
        text: '',
        files: [
          {
            mediaType: 'image/png',
            uint8Array: new Uint8Array([137, 80, 78, 71]), // PNG header
          },
        ],
      };
    }
    // Otherwise → text prompt processing
    return {
      text: 'A lush enchanted forest with towering ancient trees, moss-covered stones, winding path leading right, magical atmosphere, side-scrolling game level art',
    };
  }),
}));

vi.mock('@ai-sdk/openai', () => ({
  openai: vi.fn().mockReturnValue('mock-openai-model'),
}));

vi.mock('@ai-sdk/google', () => ({
  google: vi.fn().mockReturnValue('mock-google-model'),
}));

describe('AIService', () => {
  const service = new AIService({
    textModel: 'gpt-5.4',
    imageModel: 'gemini-3.1-flash-image-preview',
  });

  it('processPrompt calls openai with configured text model and returns a string', async () => {
    const { openai } = await import('@ai-sdk/openai');
    const result = await service.processPrompt({
      userDescription: 'enchanted forest, path to the right',
      colorMap: { '#22c55e': 'walls/ground', '#3b82f6': 'water' },
      stylePrompt: 'fantasy painted style',
    });
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
    expect(openai).toHaveBeenCalledWith('gpt-5.4');
  });

  it('generateImage calls google with configured image model and returns a Buffer', async () => {
    const { google } = await import('@ai-sdk/google');
    const result = await service.generateImage({
      prompt: 'enchanted forest scene',
      inputImage: Buffer.from('fake-sketch'),
      aspectRatio: '16:9',
    });
    expect(result).toBeInstanceOf(Buffer);
    expect(result.length).toBeGreaterThan(0);
    expect(google).toHaveBeenCalledWith('gemini-3.1-flash-image-preview');
  });

  it('generateImage works without input image', async () => {
    const result = await service.generateImage({
      prompt: 'a simple scene',
    });
    expect(result).toBeInstanceOf(Buffer);
  });

  it('generateImage includes stylePrompt in the prompt text', async () => {
    const { generateText } = await import('ai');
    await service.generateImage({
      prompt: 'forest with river',
      stylePrompt: 'hand-painted fantasy style',
    });
    const lastCall = (generateText as any).mock.calls.at(-1)[0];
    const textContent = lastCall.messages[0].content.find((c: any) => c.type === 'text');
    expect(textContent.text).toContain('hand-painted fantasy style');
    expect(textContent.text).toContain('forest with river');
  });
});
