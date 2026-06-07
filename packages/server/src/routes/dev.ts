import type { FastifyInstance, FastifyReply } from 'fastify';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { PROMPT_PRESETS, type PromptPreset } from '@playglim/shared';
import { ProvidersNotConfiguredError } from '../ai/types.js';
import type { AIService } from '../ai/service.js';

// Resolved relative to this module so it works both in the container (repo
// mounted at /app) and on the host. src/ and dist/ sit at the same depth.
const DEFAULT_PREVIEWS_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../editor-web/public/preset-previews',
);

const PREVIEW_WIDTH = 768;
const PREVIEW_HEIGHT = 432;

export interface DevRoutesOptions {
  previewsDir?: string;
}

interface PresetResult {
  id: string;
  status: 'ok' | 'error';
  message?: string;
}

export async function devRoutes(app: FastifyInstance, opts: DevRoutesOptions = {}) {
  if (process.env.DEV_ROUTES !== '1') return;

  const previewsDir = opts.previewsDir ?? DEFAULT_PREVIEWS_DIR;

  async function generatePreview(ai: AIService, preset: PromptPreset): Promise<void> {
    const processedPrompt = await ai.processPrompt({
      userDescription: preset.previewScene,
      colorMap: {},
      stylePrompt: preset.stylePrompt,
      themePrompt: preset.themePrompt,
      // preset previews always depict traversable platformer scenes
      sceneMode: 'playable',
    });
    const finalPrompt = ai.buildFinalPrompt({ prompt: processedPrompt });
    const image = await ai.generateImage({ prompt: finalPrompt, outputSize: '16:9' });
    const webp = await sharp(image)
      .resize(PREVIEW_WIDTH, PREVIEW_HEIGHT)
      .webp()
      .toBuffer();
    await mkdir(previewsDir, { recursive: true });
    await writeFile(path.join(previewsDir, `${preset.id}.webp`), webp);
  }

  async function createServiceOr409(reply: FastifyReply): Promise<AIService | null> {
    try {
      return await app.aiFactory.create();
    } catch (err) {
      if (err instanceof ProvidersNotConfiguredError) {
        reply.status(409).send({ error: 'ProvidersNotConfigured', missing: err.missing });
        return null;
      }
      throw err;
    }
  }

  async function runPreset(ai: AIService, preset: PromptPreset): Promise<PresetResult> {
    try {
      await generatePreview(ai, preset);
      return { id: preset.id, status: 'ok' };
    } catch (err) {
      return {
        id: preset.id,
        status: 'error',
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  app.post('/api/dev/preset-previews', async (_request, reply) => {
    const ai = await createServiceOr409(reply);
    if (!ai) return reply;

    const results: PresetResult[] = [];
    for (const preset of PROMPT_PRESETS) {
      results.push(await runPreset(ai, preset));
    }
    return { results };
  });

  app.post('/api/dev/preset-previews/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const preset = PROMPT_PRESETS.find((p) => p.id === id);
    if (!preset) return reply.status(404).send({ error: 'Unknown preset id' });

    const ai = await createServiceOr409(reply);
    if (!ai) return reply;

    return { results: [await runPreset(ai, preset)] };
  });
}
