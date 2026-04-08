# Tile Edge Blending Design

## Problem

When a new AI-generated tile is placed next to an existing tile, visible seams appear at the boundary. Even with overlap between tiles, the AI-generated content doesn't perfectly match the existing artwork at the edges, creating noticeable discontinuities.

## Solution

Backend post-processing using Sharp's SVG gradient alpha masks. After AI generates an image but before saving to storage, blend the new tile's edges with overlapping neighbor tiles using gradient interpolation. The result is saved permanently — no frontend effects needed.

## Algorithm

For each neighbor tile that overlaps with the newly generated tile:

1. **Calculate overlap zone** — the intersection rectangle between new and old tile in world space, converted to local coordinates of the new tile
2. **Extract neighbor fragment** — crop the old tile to the same overlap region
3. **Generate SVG gradient mask** — white (opaque) in the center of the new tile, fading to black (transparent) at the overlap edge. Gradient width = `min(overlapSize, MAX_BLEND_PX)`
4. **Apply mask to new tile** — `sharp(newTile).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }])` — the new tile becomes transparent at the overlap edge
5. **Composite old underneath** — create a canvas with the neighbor fragment placed at the overlap offset, then composite the masked new tile on top. The old tile shows through the transparent edges.

When multiple neighbors overlap (e.g., left and top), the gradient masks accumulate — each edge gets its own gradient, and corners where two gradients meet naturally multiply their alpha values.

## Configuration

- `MAX_BLEND_PX = 48` — maximum blend zone width in pixels. If the overlap is smaller, the blend zone equals the overlap size.

## Which edges get blending

Only edges where an actual overlap exists. If the new tile overlaps with a neighbor on the left side only, only the left edge gets a gradient. Non-overlapping edges remain fully opaque.

## Integration point

In `generate.ts`, between step 6 (AI generation) and step 7 (upload to storage):

```
AI generates image
    ↓
blendEdges(generatedImage, newTileRect, neighborTiles)  ← NEW
    ↓
Upload to storage
    ↓
Save tile to database
```

## Code changes

### `image-composer.service.ts`

New method `blendEdges()`:

**Input:**
- `generatedImage: Buffer` — raw AI output
- `newTile: { x, y, width, height }` — world position of the new tile
- `neighbors: Array<{ image: Buffer, x, y, width, height }>` — overlapping tiles with their images

**Output:**
- `Buffer` — the blended image (PNG)

**Logic:**
1. For each neighbor, compute the overlap rectangle in the new tile's local coordinates
2. Determine which edge the overlap is on (left/right/top/bottom) based on where the neighbor extends beyond the new tile's bounds
3. Generate an SVG gradient mask for that edge with width = `min(overlapDimension, MAX_BLEND_PX)`
4. Extract the neighbor's fragment for the overlap zone
5. Create a canvas, place the neighbor fragment, apply the gradient mask to the new tile, composite on top
6. Return the final blended image

### `generate.ts`

After AI generation (line ~211), before upload (line ~214):
1. Reuse the already-fetched `overlappingTiles` data
2. Call `composer.blendEdges(generatedImage, { x, y, width, height }, neighborData)`
3. Use the returned blended image for upload instead of raw AI output

## Edge cases

- **Overlap < MAX_BLEND_PX**: blend zone = overlap size (narrower gradient)
- **No overlapping tiles**: skip blending entirely, save AI output as-is
- **Multiple neighbors on same edge**: each neighbor's overlap gets its own blend pass
- **Neighbor fully contained within new tile**: blend all four edges of the overlap zone
- **New tile fully contained within neighbor**: blend all four edges
