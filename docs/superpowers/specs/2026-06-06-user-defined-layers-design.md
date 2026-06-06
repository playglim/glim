# User-defined layers

Date: 2026-06-06
Status: approved
Scope: shared, server (Prisma + routes), editor-web, player-web

## Goal

Replace the fixed BACKGROUND / GAME / FOREGROUND tile layer enum with
user-defined, named, ordered layers. Each layer groups three channels: tiles
(graphics), collision shapes, and (in the future) characters. Layers carry
opacity and parallax. Collisions are per layer from day one: only the layer
the player is on has active physics. This lays the foundation for future
layer-switching gameplay without building any of that mechanic now.

## Current state

- `packages/shared/src/types/tile.ts` — `TileLayer = 'BACKGROUND' | 'GAME' | 'FOREGROUND'`,
  `Tile.layer`.
- `packages/shared/src/types/level-file.ts` — level file zod schema v1 with
  the same enum on tiles; collisions and spawn have no layer.
- `packages/shared/src/converters/level-converter.ts` — `levelToFile` /
  `fileToLevel` carry the enum through.
- `packages/server/prisma/schema.prisma` — `enum TileLayer`,
  `Tile.layer TileLayer @default(GAME)`, `CollisionShape` global per level,
  `Level.spawnX/spawnY` only.
- Routes: `levels.ts` (CRUD, export/import via glim bundle), `tiles.ts`
  (list per level, delete), `collisions.ts` (CRUD per level).
- editor-web: `editor.store.ts` holds `activeTileLayer` and
  `layerVisibility { tiles, collision }`; `LeftToolbar.tsx` renders the
  BG/Game/FG switcher; `LayerPanel.tsx` renders Main Layer / Collision
  visibility toggles; `EditorApp.ts` renders one tile container plus one
  collision container; `generation.store.ts` stamps generated tiles with
  `activeTileLayer`.
- player-web: `game-scene.ts` creates three hardcoded Phaser containers
  (bg/game/fg), loads all collisions into physics, renders the character and
  multiplayer ghosts implicitly above the game layer.

## Design

### Data model (Prisma)

```
model Layer {
  id       String  @id @default(uuid())
  levelId  String
  name     String
  order    Int                  // higher = closer to camera
  opacity  Float   @default(1)
  parallax Float   @default(1)  // 1 = moves with the world
  level    Level   @relation(fields: [levelId], references: [id], onDelete: Cascade)
  tiles    Tile[]
  collisionShapes CollisionShape[]
}

Tile.layerId           String (FK -> Layer, cascade)   // replaces enum column
CollisionShape.layerId String (FK -> Layer, cascade)   // new
Level.spawnLayerId     String?                          // layer the character starts on
```

The `TileLayer` enum is removed from Prisma, shared types, the level file
schema, and the converter. Hard cutover, no compatibility reads.

Channels (tiles / collision / future characters) are not separate tables;
they are the sets of rows pointing at the same layer. A future `Character`
entity will get its own `layerId`.

### Migration

One Prisma migration:

1. Create `Layer`; for each level create layers from the enum values actually
   used by its tiles (`GAME` -> "Main", `BACKGROUND` -> "Background",
   `FOREGROUND` -> "Foreground"; order: Background 0, Main 1, Foreground 2).
   A level with no tiles gets a single "Main" layer.
2. Repoint tiles to their layer's id. Attach all existing collision shapes
   and the spawn to the "Main" layer (create it if missing).
3. Drop `Tile.layer` and the `TileLayer` enum.

New levels are created with a single "Main" layer and `spawnLayerId` set
to it.

### Level file format

`LEVEL_FILE_VERSION = 2`. Version 1 files are rejected (hard cutover).

```
version: 2
layers: [{ id, name, order, opacity, parallax }]
spawn: { x, y, layerId }
tiles: [...existing fields, layerId instead of layer]
collisionShapes: [...existing fields, plus layerId]
```

`levelToFile` emits stable layer ids (the DB ids); `fileToLevel` recreates
layers and remaps tile/collision/spawn references to the newly created rows.
Glim bundle export/import rides on this format unchanged otherwise.

### Server API

- Layers ride along `GET /api/levels/:id` (included relation, ordered by
  `order`).
- New routes (`layers.ts`):
  - `POST /api/levels/:levelId/layers` — create (name; placed on top).
  - `PATCH /api/layers/:id` — rename, opacity, parallax.
  - `POST /api/levels/:levelId/layers/reorder` — full ordered id list.
  - `DELETE /api/layers/:id` — cascades tiles and collision shapes.
    Rejected (409) when it is the level's last layer or its spawn layer.
- `PATCH /api/levels/:id` accepts `spawnLayerId` together with spawn
  coordinates.
- Tile creation (generation pipeline) and collision creation take `layerId`
  instead of the enum.

### Editor (editor-web)

One Layers panel in the side panel replaces both the BG/Game/FG switcher in
`LeftToolbar.tsx` and the current `LayerPanel.tsx`:

- Ordered list, top of list = closest to camera. Drag and drop reorders
  (persists via the reorder route).
- Click selects the active layer; new tiles (generation) and new collision
  shapes go to it. Double-click renames inline.
- Each layer row: expand chevron, name, spawn marker when it is the spawn
  layer, visibility eye (whole group). Expanded rows show Tiles and
  Collision channel rows with their own eyes. Channel visibility is editor
  state only (as today), not persisted.
- Below the list, controls for the selected layer: opacity slider (0-1) and
  parallax slider (0-2, step 0.05), persisted via PATCH. Add button above the list, delete
  button for the selected layer with a confirmation naming the tile and
  collision counts; deleting the last layer or the spawn layer is blocked in
  the UI as well.
- `editor.store.ts`: `activeTileLayer: TileLayer` becomes
  `activeLayerId: string | null`; `layerVisibility` becomes per layer id and
  channel.
- `EditorApp.ts` renders one tile container and one collision overlay per
  layer, sorted by `order`, with layer opacity applied. Parallax is not
  simulated in the editor.
- Place Spawn sets spawn coordinates and `spawnLayerId` to the active layer.

### Player (player-web)

- `game-scene.ts` builds one container per layer from the level data, sorted
  by `order`, with `alpha = opacity` and `setScrollFactor(parallax)`.
- The character and multiplayer ghosts are added to the spawn layer's
  container: layers above occlude them, layers below render behind.
- Physics static bodies are built only from the collision shapes of the
  spawn layer. Other layers' collisions stay inert until layer-switching
  gameplay exists.

### Out of scope

- Layer-switching gameplay (input, camera, state transitions).
- Character/enemy placement and the Characters channel UI.
- Layer locking, layer groups/folders.
- Reading version 1 level files or old DB rows without migration.

## Verification

- shared: converter round-trip tests for the v2 format (layers, layerId
  remapping, spawn layer), schema rejection of v1.
- server: route tests for layer CRUD, reorder, delete guards (last layer,
  spawn layer), cascade behavior.
- editor-web: store tests for active layer and channel visibility; manual
  pass for panel interactions (add, rename, reorder, opacity, delete).
- player-web: manual pass — layer order, opacity, parallax visible in game;
  collisions only active on the spawn layer.
