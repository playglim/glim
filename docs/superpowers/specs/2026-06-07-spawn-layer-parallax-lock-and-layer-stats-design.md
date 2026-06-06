# Spawn layer parallax lock and layer delete stats

Two follow-ups from the layers review: tiles on a spawn layer with parallax != 1 visually drift away from their collision shapes, and the layer-delete confirmation fetches the full tile and collision lists just to count them.

## 1. Spawn layer locked to parallax 1

Invariant: the spawn layer of a level always has `parallax === 1`. Enforced server-side, reflected in the editor UI.

### Server

- `PATCH /api/levels/:id` (`packages/server/src/routes/levels.ts`): when the body contains `spawnLayerId`, update the level and reset that layer's `parallax` to 1 in a single transaction.
- `PATCH /api/layers/:id` (`packages/server/src/routes/layers.ts`): when the target layer is the spawn layer of its level and the body contains `parallax !== 1`, respond `409` with an explanatory error (same pattern as the existing 409 on deleting the spawn layer). No silent coercion.

### Editor

- `LayersPanel.tsx`: when the selected layer is the spawn layer, the parallax slider is `disabled` with a hint "Spawn layer is locked to parallax 1".
- After `PlaceSpawnTool` sets `spawnLayerId` via `api.updateLevel`, the store refetches the current level (reusing the level-switch path) so the reset parallax shows up in the panel and on the canvas immediately.

### Tests (server)

- Setting `spawnLayerId` resets that layer's parallax to 1.
- PATCH parallax on the spawn layer returns 409.
- PATCH parallax on a non-spawn layer still works.

## 2. Layer delete counters

- New endpoint `GET /api/layers/:id/stats` returning `{ tiles: number, collisions: number }` via `prisma.tile.count({ where: { layerId } })` and the collision equivalent. 404 for an unknown layer.
- `packages/editor-web/src/api/client.ts`: add `getLayerStats(id)`.
- `LayersPanel.requestDelete` uses the stats endpoint instead of `listTiles` + `listCollisions` + client-side filtering.

## Out of scope

- No player-web changes: the runtime reads parallax as before; the invariant guarantees 1 on the spawn layer.
