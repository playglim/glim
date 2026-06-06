# Glim — Data Model

The database schema (PostgreSQL via Prisma) and the on-disk level bundle format.

## Database

Schema source of truth: `packages/server/prisma/schema.prisma`.

### Level

- `id` (UUID), `name`, `authorName` (default `'anonymous'`)
- `stylePrompt`, `themePrompt` (free text — fed into the AI provider during tile generation)
- `spawnX`, `spawnY` (player start position)
- `spawnLayerId` (nullable FK to Layer — the layer the character starts on; only this layer's collisions are active in the player)
- `publishedAt` (nullable — null means draft)
- `createdAt`, `updatedAt`

### Layer

User-defined, named, ordered layers. New levels start with a single "Main" layer.

- `id`, `levelId`
- `name` (user-editable)
- `order` (integer; higher = closer to camera)
- `opacity` (0-1, rendered in editor and game)
- `parallax` (camera scroll factor in the game; 1 = moves with the world, editor does not simulate it)

### Tile

- `id`, `levelId`, `layerId` (FK to Layer; `levelId` is denormalised for viewport queries and must equal `layer.levelId`)
- `x, y, width, height` (world-space coordinates)
- `imageKey` (MinIO object key for the tile's PNG/WebP)
- `prompt` (the prompt used to generate this tile; preserved for re-rolls)
- `zIndex` (ordering within the layer)

### CollisionShape

- `id`, `levelId`, `layerId` (FK to Layer; collisions belong to a layer and are only active when the player is on it)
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

`level.json` schema (version 2; version 1 files are rejected):

```jsonc
{
  "version": 2,
  "name": "Level name",
  "author": "anonymous",
  "stylePrompt": "...",
  "themePrompt": "...",
  "layers": [
    { "id": "layer-a", "name": "Main", "order": 0, "opacity": 1, "parallax": 1 }
  ],
  "spawn": { "x": 100, "y": 500, "layerId": "layer-a" },
  "tiles": [
    {
      "x": 0, "y": 0, "width": 512, "height": 512,
      "layerId": "layer-a",
      "imageRef": "assets/tile-001.webp",
      "prompt": "...",
      "zIndex": 0
    }
  ],
  "collisionShapes": [
    { "type": "WALL", "layerId": "layer-a", "vertices": [[0,600],[800,600],[800,650],[0,650]] }
  ]
}
```

Layer ids in the file are file-local; the import remaps them to fresh ids.

Validation at import time uses Zod (`packages/shared/src/types/level-file.ts`). The converters between the bundle shape and the database shape live in `packages/shared/src/converters/level-converter.ts`.
