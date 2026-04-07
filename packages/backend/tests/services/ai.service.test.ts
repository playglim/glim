import { describe, it, expect, vi } from 'vitest';
import { AIService } from '../../src/services/ai.service.js';

vi.mock('ai', () => ({
  generateText: vi.fn().mockImplementation(async (opts: any) => {
    if (opts.providerOptions?.google?.responseModalities?.includes('IMAGE')) {
      return {
        text: '',
        files: [
          {
            mediaType: 'image/png',
            uint8Array: new Uint8Array([137, 80, 78, 71]),
          },
        ],
      };
    }
    return {
      text: 'A lush enchanted forest with towering ancient trees',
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

  it('processPrompt calls openai with configured text model', async () => {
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

  it('generateImage passes aspectRatio and imageSize to google imageConfig', async () => {
    const { generateText } = await import('ai');
    await service.generateImage({
      prompt: 'enchanted forest scene',
      aspectRatio: '16:9',
      imageSize: '2K',
    });
    const lastCall = (generateText as any).mock.calls.at(-1)[0];
    expect(lastCall.providerOptions.google.imageConfig).toEqual({
      aspectRatio: '16:9',
      imageSize: '2K',
    });
  });

  it('generateImage returns a Buffer', async () => {
    const { google } = await import('@ai-sdk/google');
    const result = await service.generateImage({
      prompt: 'enchanted forest scene',
      inputImage: Buffer.from('fake-sketch'),
      aspectRatio: '16:9',
      imageSize: '1K',
    });
    expect(result).toBeInstanceOf(Buffer);
    expect(google).toHaveBeenCalledWith('gemini-3.1-flash-image-preview');
  });

  it('generateImage includes stylePrompt in prompt text', async () => {
    const { generateText } = await import('ai');
    await service.generateImage({
      prompt: 'forest with river',
      stylePrompt: 'hand-painted fantasy style',
      aspectRatio: '1:1',
      imageSize: '1K',
    });
    const lastCall = (generateText as any).mock.calls.at(-1)[0];
    const textContent = lastCall.messages[0].content.find((c: any) => c.type === 'text');
    expect(textContent.text).toContain('hand-painted fantasy style');
    expect(textContent.text).toContain('forest with river');
  });
});
