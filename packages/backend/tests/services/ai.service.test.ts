import { describe, it, expect, vi } from 'vitest';
import { AIService } from '../../src/services/ai.service.js';

vi.mock('ai', () => ({
  generateText: vi.fn().mockResolvedValue({
    text: 'A lush enchanted forest with towering ancient trees, moss-covered stones, winding path leading right, magical atmosphere, side-scrolling game level art',
  }),
}));

vi.mock('@ai-sdk/openai', () => ({
  openai: vi.fn().mockReturnValue('mock-openai-model'),
}));

describe('AIService', () => {
  const service = new AIService({
    nanobananaApiUrl: 'https://fake.api',
    nanobananaApiKey: 'fake-key',
  });

  it('processPrompt returns a processed prompt string', async () => {
    const result = await service.processPrompt({
      userDescription: 'enchanted forest, path to the right',
      colorMap: { '#22c55e': 'walls/ground', '#3b82f6': 'water' },
      stylePrompt: 'fantasy painted style',
    });
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });

  it('generateImage returns a Buffer', async () => {
    // Mock NanoBanana's fetch call
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ image: Buffer.from('fake-png-data').toString('base64') }),
    });
    global.fetch = mockFetch;

    const result = await service.generateImage({
      prompt: 'enchanted forest scene',
      inputImage: Buffer.from('fake-sketch'),
      aspectRatio: '16:9',
    });
    expect(result).toBeInstanceOf(Buffer);

    // Verify fetch was called with correct URL and auth
    expect(mockFetch).toHaveBeenCalledWith(
      'https://fake.api/generate',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Authorization': 'Bearer fake-key',
        }),
      }),
    );
  });
});
