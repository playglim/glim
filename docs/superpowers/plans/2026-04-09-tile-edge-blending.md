# Tile Edge Blending Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate visible seams between adjacent AI-generated tiles by applying gradient alpha blending at overlap edges on the backend.

**Architecture:** New `blendEdges` method on `ImageComposerService` generates a per-pixel alpha mask from overlap geometry, applies it to the new tile via Sharp `dest-in` composite, then composites the masked tile over neighbor fragments. Called in `generate.ts` between AI generation and storage upload.

**Tech Stack:** Sharp (composite, raw buffers, `dest-in` blend), TypeScript, Vitest

---

## File Structure

- **Modify:** `packages/backend/src/services/image-composer.service.ts` — add `blendEdges()` method + new interfaces
- **Modify:** `packages/backend/src/routes/generate.ts` — call `blendEdges()` after AI generation
- **Modify:** `packages/backend/tests/services/image-composer.service.test.ts` — add blendEdges tests

---

### Task 1: blendEdges passthrough when no neighbors

**Files:**
- Modify: `packages/backend/tests/services/image-composer.service.test.ts`
- Modify: `packages/backend/src/services/image-composer.service.ts`

- [ ] **Step 1: Write the failing test**

```typescript
describe('blendEdges', () => {
  const composer = new ImageComposerService();

  it('returns the original image when there are no neighbors', async () => {
    const redTile = await sharp({
      create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 255 } },
    }).png().toBuffer();

    const result = await composer.blendEdges({
      generatedImage: redTile,
      newTile: { x: 0, y: 0, width: 100, height: 100 },
      neighbors: [],
    });

    const { data } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    // Center pixel should be pure red
    const idx = (50 * 100 + 50) * 4;
    expect(data[idx]).toBe(255);     // R
    expect(data[idx + 1]).toBe(0);   // G
    expect(data[idx + 2]).toBe(0);   // B
    expect(data[idx + 3]).toBe(255); // A
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/backend && npx vitest run tests/services/image-composer.service.test.ts`
Expected: FAIL — `blendEdges` does not exist

- [ ] **Step 3: Add interfaces and skeleton method**

In `image-composer.service.ts`, add after existing `ComposeParams` interface:

```typescript
interface BlendNeighbor {
  image: Buffer;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface BlendEdgesParams {
  generatedImage: Buffer;
  newTile: { x: number; y: number; width: number; height: number };
  neighbors: BlendNeighbor[];
}

const MAX_BLEND_PX = 48;
```

Add method to `ImageComposerService`:

```typescript
async blendEdges(params: BlendEdgesParams): Promise<Buffer> {
  const { generatedImage, neighbors } = params;
  if (neighbors.length === 0) return generatedImage;
  return generatedImage;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/backend && npx vitest run tests/services/image-composer.service.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/backend/src/services/image-composer.service.ts packages/backend/tests/services/image-composer.service.test.ts
git commit -m "feat: add blendEdges skeleton to ImageComposerService"
```

---

### Task 2: Single-edge gradient blending

**Files:**
- Modify: `packages/backend/tests/services/image-composer.service.test.ts`
- Modify: `packages/backend/src/services/image-composer.service.ts`

- [ ] **Step 1: Write the failing test**

A green neighbor extends to the left of a red new tile, overlapping by 40px. After blending, the left edge should transition from green to red.

```typescript
it('blends the left edge when a neighbor overlaps from the left', async () => {
  const newImage = await sharp({
    create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 255 } },
  }).png().toBuffer();

  const neighborImage = await sharp({
    create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 255, b: 0, alpha: 255 } },
  }).png().toBuffer();

  const result = await composer.blendEdges({
    generatedImage: newImage,
    newTile: { x: 60, y: 0, width: 100, height: 100 },
    neighbors: [{
      image: neighborImage,
      x: 0, y: 0, width: 100, height: 100,
      // Neighbor covers x=0..100, new tile covers x=60..160
      // Overlap: x=60..100, width=40px. Neighbor extends left of new tile.
    }],
  });

  const { data, info } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  const pixel = (px: number, py: number) => {
    const i = (py * info.width + px) * ch;
    return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
  };

  // x=0 (left edge): gradient alpha ≈ 0, neighbor shows through → green
  const left = pixel(0, 50);
  expect(left.g).toBeGreaterThan(200);
  expect(left.r).toBeLessThan(55);

  // x=40+ (past blend zone): fully new tile → red
  const right = pixel(80, 50);
  expect(right.r).toBeGreaterThan(200);
  expect(right.g).toBeLessThan(55);

  // x=20 (mid blend): mix of red and green
  const mid = pixel(20, 50);
  expect(mid.r).toBeGreaterThan(50);
  expect(mid.r).toBeLessThan(200);
  expect(mid.g).toBeGreaterThan(50);
  expect(mid.g).toBeLessThan(200);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/backend && npx vitest run tests/services/image-composer.service.test.ts`
Expected: FAIL — left edge is still pure red (no blending implemented)

- [ ] **Step 3: Implement blendEdges core logic**

Replace the skeleton `blendEdges` method with:

```typescript
async blendEdges(params: BlendEdgesParams): Promise<Buffer> {
  const { generatedImage, newTile, neighbors } = params;
  if (neighbors.length === 0) return generatedImage;

  const genMeta = await sharp(generatedImage).metadata();
  const pixelW = genMeta.width!;
  const pixelH = genMeta.height!;
  const scaleX = pixelW / newTile.width;
  const scaleY = pixelH / newTile.height;

  let leftBlend = 0, rightBlend = 0, topBlend = 0, bottomBlend = 0;
  const fragmentComposites: sharp.OverlayOptions[] = [];

  for (const neighbor of neighbors) {
    // Overlap in world space
    const ox1 = Math.max(neighbor.x, newTile.x);
    const oy1 = Math.max(neighbor.y, newTile.y);
    const ox2 = Math.min(neighbor.x + neighbor.width, newTile.x + newTile.width);
    const oy2 = Math.min(neighbor.y + neighbor.height, newTile.y + newTile.height);
    if (ox2 <= ox1 || oy2 <= oy1) continue;

    const localW = ox2 - ox1;
    const localH = oy2 - oy1;

    // Which edges does this neighbor extend beyond?
    if (neighbor.x < newTile.x)
      leftBlend = Math.max(leftBlend, Math.min(localW, MAX_BLEND_PX));
    if (neighbor.x + neighbor.width > newTile.x + newTile.width)
      rightBlend = Math.max(rightBlend, Math.min(localW, MAX_BLEND_PX));
    if (neighbor.y < newTile.y)
      topBlend = Math.max(topBlend, Math.min(localH, MAX_BLEND_PX));
    if (neighbor.y + neighbor.height > newTile.y + newTile.height)
      bottomBlend = Math.max(bottomBlend, Math.min(localH, MAX_BLEND_PX));

    // Extract neighbor fragment for the overlap zone
    const nMeta = await sharp(neighbor.image).metadata();
    const nScaleX = nMeta.width! / neighbor.width;
    const nScaleY = nMeta.height! / neighbor.height;

    const extractLeft = Math.round((ox1 - neighbor.x) * nScaleX);
    const extractTop = Math.round((oy1 - neighbor.y) * nScaleY);
    const extractW = Math.round(localW * nScaleX);
    const extractH = Math.round(localH * nScaleY);
    const targetW = Math.round(localW * scaleX);
    const targetH = Math.round(localH * scaleY);
    const targetX = Math.round((ox1 - newTile.x) * scaleX);
    const targetY = Math.round((oy1 - newTile.y) * scaleY);

    const fragment = await sharp(neighbor.image)
      .extract({ left: extractLeft, top: extractTop, width: extractW, height: extractH })
      .resize(targetW, targetH, { fit: 'fill' })
      .ensureAlpha()
      .png()
      .toBuffer();

    fragmentComposites.push({ input: fragment, left: targetX, top: targetY });
  }

  if (leftBlend === 0 && rightBlend === 0 && topBlend === 0 && bottomBlend === 0) {
    return generatedImage;
  }

  // Scale blend widths to pixel space
  const pxL = Math.round(leftBlend * scaleX);
  const pxR = Math.round(rightBlend * scaleX);
  const pxT = Math.round(topBlend * scaleY);
  const pxB = Math.round(bottomBlend * scaleY);

  // Build RGBA alpha mask
  const rgba = Buffer.alloc(pixelW * pixelH * 4);
  for (let y = 0; y < pixelH; y++) {
    for (let x = 0; x < pixelW; x++) {
      const i = (y * pixelW + x) * 4;
      let a = 1;
      if (pxL > 0) a *= Math.min(x / pxL, 1);
      if (pxR > 0) a *= Math.min((pixelW - 1 - x) / pxR, 1);
      if (pxT > 0) a *= Math.min(y / pxT, 1);
      if (pxB > 0) a *= Math.min((pixelH - 1 - y) / pxB, 1);
      rgba[i] = 255;
      rgba[i + 1] = 255;
      rgba[i + 2] = 255;
      rgba[i + 3] = Math.round(a * 255);
    }
  }

  const mask = await sharp(rgba, { raw: { width: pixelW, height: pixelH, channels: 4 } })
    .png()
    .toBuffer();

  // Apply mask to generated image (edges become transparent)
  const masked = await sharp(generatedImage)
    .ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' as const }])
    .png()
    .toBuffer();

  // Build background canvas with neighbor fragments
  const background = await sharp({
    create: { width: pixelW, height: pixelH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(fragmentComposites)
    .png()
    .toBuffer();

  // Composite masked new tile over neighbor background
  return sharp(background)
    .composite([{ input: masked }])
    .png()
    .toBuffer();
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/backend && npx vitest run tests/services/image-composer.service.test.ts`
Expected: PASS — all 3 tests (2 existing + 1 new blend test)

- [ ] **Step 5: Commit**

```bash
git add packages/backend/src/services/image-composer.service.ts packages/backend/tests/services/image-composer.service.test.ts
git commit -m "feat: implement gradient edge blending in ImageComposerService"
```

---

### Task 3: Multi-edge and corner blending

**Files:**
- Modify: `packages/backend/tests/services/image-composer.service.test.ts`

- [ ] **Step 1: Write the test**

Two neighbors: one from the left, one from the top. The top-left corner should blend from both directions.

```typescript
it('blends multiple edges when neighbors overlap from different sides', async () => {
  const newImage = await sharp({
    create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 255 } },
  }).png().toBuffer();

  const leftNeighbor = await sharp({
    create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 255, b: 0, alpha: 255 } },
  }).png().toBuffer();

  const topNeighbor = await sharp({
    create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 255, alpha: 255 } },
  }).png().toBuffer();

  const result = await composer.blendEdges({
    generatedImage: newImage,
    newTile: { x: 60, y: 60, width: 100, height: 100 },
    neighbors: [
      { image: leftNeighbor, x: 0, y: 60, width: 100, height: 100 },
      // Overlap: x=60..100, y=60..160 → 40px from left
      { image: topNeighbor, x: 60, y: 0, width: 100, height: 100 },
      // Overlap: x=60..160, y=60..100 → 40px from top
    ],
  });

  const { data, info } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  const pixel = (px: number, py: number) => {
    const i = (py * info.width + px) * ch;
    return { r: data[i], g: data[i + 1], b: data[i + 2], a: data[i + 3] };
  };

  // Center (80,80) — far from both edges — should be pure red
  const center = pixel(80, 80);
  expect(center.r).toBeGreaterThan(200);

  // Left edge mid-height (0, 50) — should show left neighbor (green)
  const leftEdge = pixel(0, 50);
  expect(leftEdge.g).toBeGreaterThan(200);

  // Top edge mid-width (50, 0) — should show top neighbor (blue)
  const topEdge = pixel(50, 0);
  expect(topEdge.b).toBeGreaterThan(200);

  // Corner (0,0) — both gradients reduce alpha to near-zero
  // The result depends on which neighbor fragment is on top
  // but the new tile's red should be mostly gone
  const corner = pixel(0, 0);
  expect(corner.r).toBeLessThan(55);
});
```

- [ ] **Step 2: Run test to verify it passes**

Run: `cd packages/backend && npx vitest run tests/services/image-composer.service.test.ts`
Expected: PASS — multi-edge blending should work with existing implementation (gradient alpha values multiply at corners)

- [ ] **Step 3: Commit**

```bash
git add packages/backend/tests/services/image-composer.service.test.ts
git commit -m "test: add multi-edge and corner blending test"
```

---

### Task 4: Integrate blendEdges into generate route

**Files:**
- Modify: `packages/backend/src/routes/generate.ts`

- [ ] **Step 1: Save raw neighbor images during download loop**

In the `/api/generate/image` handler, modify the tile download loop (around line 168) to also store raw image buffers:

```typescript
// 2. Build overlapping tile fragments
const tileFragments = [];
const rawTileImages = new Map<string, Buffer>();

for (const tile of overlappingTiles) {
  const tileImage = await storage.download(tile.imageKey);
  rawTileImages.set(tile.id, tileImage);

  // ... existing tileFragments.push logic (unchanged) ...
}
```

- [ ] **Step 2: Call blendEdges after AI generation**

After the `ai.generateImage()` call (around line 211) and before the upload (around line 214), add:

```typescript
// 6b. Blend edges with overlapping neighbors
const blendNeighbors = overlappingTiles.map(tile => ({
  image: rawTileImages.get(tile.id)!,
  x: tile.x,
  y: tile.y,
  width: tile.width,
  height: tile.height,
}));

const finalImage = await composer.blendEdges({
  generatedImage,
  newTile: { x, y, width, height },
  neighbors: blendNeighbors,
});
```

Then change the upload to use `finalImage` instead of `generatedImage`:

```typescript
await storage.upload(imageKey, finalImage);
```

- [ ] **Step 3: Run existing tests**

Run: `cd packages/backend && npx vitest run`
Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add packages/backend/src/routes/generate.ts
git commit -m "feat: integrate tile edge blending into generate route"
```
