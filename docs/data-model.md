# Glim — Data Model

The database schema (PostgreSQL via Prisma) and the on-disk level bundle format.

## Database

Schema source of truth: `packages/server/prisma/schema.prisma`.

### Level

- `id` (UUID), `name`, `authorName` (default `'anonymous'`)
- `stylePrompt`, `themePrompt` (free text — fed into the AI provider during tile generation)
- `spawnX`, `spawnY` (player start position)
- `publishedAt` (nullable — null means draft)
- `createdAt`, `updatedAt`

### Tile

- `id`, `levelId`
- `x, y, width, height` (world-space coordinates)
- `imageKey` (MinIO object key for the tile's PNG/WebP)
- `prompt` (the prompt used to generate this tile; preserved for re-rolls)
- `layer` (one of `BACKGROUND`, `GAME`, `FOREGROUND`)
- `zIndex` (ordering within the layer)

### CollisionShape

- `id`, `levelId`
- `type` (one of `WALL`, `HAZARD`, `WATER`, `EXIT`)
- `vertices` (JSON array of `[number, number]` pairs)
- `metadata` (JSON object, currently unused by the runtime — reserved for future per-shape config)

### AiProviderCredential and AiSettings

Encrypted at rest with AES-256-GCM. The master key lives only in `.env` (`SETTINGS_ENCRYPTION_KEY`). Losing or rotating it invalidates stored credentials.

## Bundle format (`.glim`)

A standard ZIP archive.

```
my-level.glim/
  level.json
  assets/
    tile-001.webp
    tile-002.webp
    ...
```

`level.json` schema:

```jsonc
{
  "version": 1,
  "name": "Level name",
  "author": "anonymous",
  "stylePrompt": "...",
  "themePrompt": "...",
  "spawn": { "x": 100, "y": 500 },
  "tiles": [
    {
      "x": 0, "y": 0, "width": 512, "height": 512,
      "layer": "GAME",
      "imageRef": "assets/tile-001.webp",
      "prompt": "...",
      "zIndex": 0
    }
  ],
  "collisionShapes": [
    { "type": "WALL", "vertices": [[0,600],[800,600],[800,650],[0,650]] }
  ]
}
```

Validation at import time uses Zod (`packages/shared/src/types/level-file.ts`). The converters between the bundle shape and the database shape live in `packages/shared/src/converters/level-converter.ts`.
