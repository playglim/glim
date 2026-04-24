import type { FastifyInstance } from 'fastify';
import { registry } from '../ai/registry.js';
import { encrypt } from '../ai/crypto.js';

export async function settingsRoutes(app: FastifyInstance) {
  const prisma = app.prisma;

  app.get('/api/settings/ai/providers', async () => {
    return registry.all().map((p) => ({
      id: p.id,
      label: p.label,
      kinds: p.kinds,
      models: p.models,
      supportedOutputSizes: p.supportedOutputSizes,
    }));
  });

  app.get('/api/settings/ai', async () => {
    const settings = await prisma.aiSettings.findUnique({ where: { id: 1 } });
    const credRows = await prisma.aiProviderCredential.findMany({
      select: { providerId: true },
    });
    const configured = new Set(credRows.map((c) => c.providerId));

    return {
      active: {
        text:
          settings?.textProviderId && settings.textModel
            ? { providerId: settings.textProviderId, model: settings.textModel }
            : null,
        image:
          settings?.imageProviderId && settings.imageModel
            ? { providerId: settings.imageProviderId, model: settings.imageModel }
            : null,
      },
      credentials: registry.all().map((p) => ({
        providerId: p.id,
        configured: configured.has(p.id),
      })),
    };
  });

  app.put<{ Params: { providerId: string }; Body: { apiKey: string } }>(
    '/api/settings/ai/credentials/:providerId',
    {
      schema: {
        body: {
          type: 'object',
          required: ['apiKey'],
          properties: { apiKey: { type: 'string', minLength: 1 } },
        },
      },
    },
    async (request, reply) => {
      const { providerId } = request.params;
      if (!registry.get(providerId)) {
        return reply.status(400).send({ error: 'InvalidProvider', providerId });
      }
      const { apiKey } = request.body;
      const bytes = encrypt(apiKey);
      await prisma.aiProviderCredential.upsert({
        where: { providerId },
        create: {
          providerId,
          apiKeyCiphertext: bytes.ciphertext,
          apiKeyIv: bytes.iv,
          apiKeyAuthTag: bytes.authTag,
        },
        update: {
          apiKeyCiphertext: bytes.ciphertext,
          apiKeyIv: bytes.iv,
          apiKeyAuthTag: bytes.authTag,
        },
      });
      app.aiFactory.invalidate();
      return reply.status(204).send();
    },
  );

  app.delete<{ Params: { providerId: string } }>(
    '/api/settings/ai/credentials/:providerId',
    async (request, reply) => {
      const { providerId } = request.params;
      await prisma.aiProviderCredential.deleteMany({ where: { providerId } });
      app.aiFactory.invalidate();
      return reply.status(204).send();
    },
  );

  const activeSlotSchema = {
    oneOf: [
      { type: 'null' },
      {
        type: 'object',
        required: ['providerId', 'model'],
        additionalProperties: false,
        properties: {
          providerId: { type: 'string', minLength: 1 },
          model: { type: 'string', minLength: 1 },
        },
      },
    ],
  };

  app.put<{
    Body: {
      text?: { providerId: string; model: string } | null;
      image?: { providerId: string; model: string } | null;
    };
  }>(
    '/api/settings/ai/active',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            text: activeSlotSchema,
            image: activeSlotSchema,
          },
        },
      },
    },
    async (request, reply) => {
      const { text, image } = request.body ?? {};

      for (const [slot, choice] of [
        ['text', text],
        ['image', image],
      ] as const) {
        if (!choice) continue;
        const mod = registry.get(choice.providerId);
        if (!mod) {
          return reply.status(400).send({ error: 'InvalidProvider', slot, providerId: choice.providerId });
        }
        const model = mod.models.find((m) => m.id === choice.model && m.kind === slot);
        if (!model) {
          return reply
            .status(400)
            .send({ error: 'InvalidModel', slot, providerId: choice.providerId, model: choice.model });
        }
      }

      const existing = await prisma.aiSettings.findUnique({ where: { id: 1 } });
      const data = {
        textProviderId: text === null ? null : text?.providerId ?? existing?.textProviderId ?? null,
        textModel: text === null ? null : text?.model ?? existing?.textModel ?? null,
        imageProviderId:
          image === null ? null : image?.providerId ?? existing?.imageProviderId ?? null,
        imageModel: image === null ? null : image?.model ?? existing?.imageModel ?? null,
      };

      await prisma.aiSettings.upsert({
        where: { id: 1 },
        create: { id: 1, ...data },
        update: data,
      });
      app.aiFactory.invalidate();
      return reply.status(204).send();
    },
  );
}
