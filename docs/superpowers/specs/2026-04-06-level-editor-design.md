# Embers of Life — Level Editor Design Spec

## Overview

AI-powered level editor for a 2D platformer game (Rayman Legends style). The editor allows creating game levels by generating artwork via AI image generation, composing it on an infinite canvas, and overlaying collision geometry for gameplay.

This spec covers the **editor only** — game engine and game-serving API endpoints are out of scope for this iteration.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Monorepo | Turborepo + npm workspaces |
| Frontend | React + Vite + TypeScript |
| Canvas/Rendering | PixiJS (WebGL) |
| State Management | Zustand |
| Backend | Node.js + Fastify + TypeScript |
| ORM | Prisma |
| Database | PostgreSQL |
| Object Storage | MinIO (S3-compatible) |
| AI Integration | Vercel AI SDK (`ai`) |
| Image Processing | sharp (backend) |
| Dev Environment | docker-compose (PostgreSQL + MinIO) |

## Monorepo Structure

```
embers-of-life/
├── package.json              — root, workspaces config
├── turbo.json                — Turborepo pipeline
├── docker-compose.yml        — PostgreSQL + MinIO (dev)
├── .env.example
│
└── packages/
    ├── shared/               — shared TypeScript types & contracts
    │   └── src/
    │       ├── types/        — Project, Level, Tile, CollisionShape
    │       ├── dto/          — request/response DTOs
    │       └── constants/    — aspect ratios, colors, collision types
    │
    ├── backend/              — Fastify + Prisma + MinIO
    │   ├── src/
    │   │   ├── server.ts
    │   │   ├── routes/
    │   │   │   ├── projects.ts
    │   │   │   ├── levels.ts
    │   │   │   ├── tiles.ts
    │   │   │   ├── collisions.ts
    │   │   │   └── generate.ts
    │   │   ├── services/
    │   │   │   ├── ai.service.ts
    │   │   │   ├── storage.service.ts
    │   │   │   └── image-composer.service.ts
    │   │   └── ai-providers/
    │   │       └── nanobanana.provider.ts
    │   ├── prisma/schema.prisma
    │   └── .env
    │
    └── frontend/             — React + Vite + PixiJS
        └── src/
            ├── main.tsx
            ├── App.tsx
            ├── components/       — React UI
            │   ├── Toolbar.tsx
            │   ├── SidePanel.tsx
            │   ├── LayerPanel.tsx
            │   └── PromptEditor.tsx
            ├── editor/           — PixiJS logic
            │   ├── EditorApp.ts
            │   ├── Viewport.ts
            │   ├── TileLayer.ts
            │   ├── SketchLayer.ts
            │   ├── CollisionLayer.ts
            │   └── tools/
            │       ├── PanTool.ts
            │       ├── SelectAreaTool.ts
            │       ├── SketchBrushTool.ts
            │       └── CollisionPolygonTool.ts
            ├── api/              — HTTP client to backend
            └── stores/           — Zustand state management
```

## Data Model

### Project

The top-level entity representing an entire game world.

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| name | string | Project name |
| stylePrompt | text | Fixed AI style prompt sent with every generation request |
| createdAt | timestamp | |

### Level

One map/level within a project.

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| projectId | FK → Project | |
| name | string | Level name |
| createdAt | timestamp | |

### Tile

One AI-generated image placed on the canvas.

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| levelId | FK → Level | |
| x | float | X position on canvas (pixels) |
| y | float | Y position on canvas (pixels) |
| width | int | Image width (pixels) |
| height | int | Image height (pixels) |
| imageKey | string | Key in MinIO storage |
| prompt | text | The processed prompt used for generation |
| zIndex | int | Rendering order |
| createdAt | timestamp | |

Tiles have free-form positioning (no grid). They can overlap — zIndex determines rendering order.

### CollisionShape

A closed polygon defining a collision/interaction zone.

| Field | Type | Description |
|-------|------|-------------|
| id | UUID | Primary key |
| levelId | FK → Level | |
| type | enum | WALL, HAZARD, WATER |
| vertices | jsonb | Array of [x, y] coordinate pairs |
| metadata | jsonb | Future extensibility (damage amount, etc.) |

CollisionShapes are independent of Tiles — they live on a separate layer and are drawn after AI image generation.

### Relationships

- Project 1 → N Level
- Level 1 → N Tile
- Level 1 → N CollisionShape

## Editor UI Layout

The editor is a single-page application with four zones:

### Top Toolbar
- Project name + Level name (with selection/switching)
- Zoom level indicator
- Cursor world coordinates (x, y)

### Left Toolbar (tools + colors)
- **Pan Tool (✋)** — move around the canvas
- **Select Area Tool (⬒)** — draw a rectangle to define the area for AI generation
- **Sketch Brush Tool (🖌️)** — draw colored shapes as hints for AI
- **Collision Polygon Tool (📐)** — draw closed polygons for collision geometry
- **Color Palette** — 5 sketch colors (green=walls, blue=water, red=hazard, orange=doors, white=empty space)

### Central Canvas (PixiJS)
- Infinite canvas with pan and zoom
- Renders all layers (tiles, sketches, collisions, UI overlays)
- Dot grid background for orientation

### Right Side Panel
- **Style Prompt** (read-only display) — the fixed project-level style prompt
- **User Description** (textarea) — free-form description of what to generate
- **Processed Prompt** (read-only) — the AI-processed prompt ready for image generation
- **"Process Prompt" button** — sends user description to OpenAI via Vercel AI SDK
- **Aspect Ratio Presets** — 16:9, 1:1, 9:16, 3:2, Custom
- **"Generate" button** — triggers the full AI generation pipeline
- **Layer Panel** — toggle visibility of each layer (Tiles, Sketch, Collision-Wall, Collision-Hazard, Collision-Water)

## PixiJS Layer System

Four layers rendered as PixiJS Containers with ascending zIndex:

| zIndex | Layer | Description |
|--------|-------|-------------|
| 0 | TileLayer | Sprites of AI-generated images. Lazy-loaded: only tiles visible in viewport + 1 screen margin are loaded. Others show placeholder frames. |
| 1 | SketchLayer | Graphics with colored brush strokes. Temporary — cleared after AI generation for the area. |
| 2 | CollisionLayer | Semi-transparent colored polygons. Visible in editor, hidden in game. Green=WALL, Red=HAZARD, Blue=WATER. |
| 3 | UIOverlay | Selection rectangles, area borders, tool cursors, overlap zone highlights. |

## AI Generation Pipeline

### Two-Part Prompt System

1. **Fixed prompt (stylePrompt)** — lives on the Project entity. Describes the overall art style (e.g., "Fantasy hand-painted style, lush vegetation, magical atmosphere, game level art, side-scrolling platformer"). Sent with every generation request.

2. **Variable prompt** — composed per generation:
   - User writes a free-form description
   - User optionally draws a color-coded sketch
   - Both are sent to OpenAI (via Vercel AI SDK `generateText()`) which produces a professional image generation prompt
   - The user can review and edit the processed prompt before generation

### Pipeline Steps

1. **Select area** — user draws a rectangle on the canvas (with optional aspect ratio constraint)
2. **Sketch (optional)** — user draws colored shapes inside the selected area as AI hints
3. **Describe** — user writes what they want in the side panel
4. **Process prompt** — backend sends (user description + color map) to OpenAI → receives a professional prompt
5. **Compose input image** — backend (ImageComposerService using sharp):
   - Rasterizes the sketch from the selected area
   - Checks if the selected area overlaps with any existing tiles
   - If overlapping: fetches those tile images from MinIO, crops the overlapping regions, composites them onto the input image
   - This gives NanoBanana context to continue the existing scene
6. **Generate** — backend sends (stylePrompt + processed prompt + input image) to NanoBanana via Vercel AI SDK `generateImage()` with custom ImageModelV3 provider
7. **Save & place** — generated image uploaded to MinIO, tile metadata saved to PostgreSQL, tile appears on canvas at the selected position
8. **Clean sketch** — sketch layer content in the generated area is cleared

### Visual Consistency Mechanism

When a new tile's area overlaps with existing tiles:
- The overlapping fragments of existing tiles are included in the input image
- The prompt is augmented with instructions to continue the scene seamlessly
- This ensures NanoBanana generates art that visually connects with the existing map

## Backend Services

### AIService (`ai.service.ts`)

Single service using Vercel AI SDK for all AI operations:

- `processPrompt(userDescription, colorMap, stylePrompt)` — calls `generateText()` with configurable LLM provider (default: OpenAI GPT-4o). System prompt instructs the model about the game level art context.
- `generateImage(prompt, inputImage, aspectRatio)` — calls `generateImage()` with configurable image provider (default: NanoBanana via custom `ImageModelV3` provider).

Provider switching is a config change, not a code change.

### ImageComposerService (`image-composer.service.ts`)

Composes the input image for NanoBanana using sharp:

- Accepts: sketch bitmap + list of overlapping tile regions
- Fetches overlapping tile images from MinIO via StorageService
- Crops and composites everything into a single input image
- Returns the composed image buffer

### StorageService (`storage.service.ts`)

Abstraction over MinIO:

- `upload(key, buffer)` — upload image
- `download(key)` — download image buffer
- `delete(key)` — delete image
- `getPresignedUrl(key)` — generate temporary access URL if needed

### NanoBanana Provider (`nanobanana.provider.ts`)

Custom Vercel AI SDK `ImageModelV3` implementation wrapping the NanoBanana REST API. Handles authentication, request formatting, and response parsing specific to NanoBanana.

## REST API Endpoints

### Projects

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/projects` | List projects |
| POST | `/api/projects` | Create project (name, stylePrompt) |
| PATCH | `/api/projects/:id` | Update project (e.g., change stylePrompt) |

### Levels

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/projects/:projectId/levels` | List levels in project |
| POST | `/api/projects/:projectId/levels` | Create level |

### Tiles

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/levels/:levelId/tiles` | Get tiles (with spatial pagination) |
| GET | `/api/tiles/:id/image` | Proxy to MinIO (serve tile image) |
| DELETE | `/api/tiles/:id` | Delete tile (+ image from MinIO) |

### Collisions

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/levels/:levelId/collisions` | Get collision shapes (with spatial pagination) |
| POST | `/api/levels/:levelId/collisions` | Create collision shape (type, vertices) |
| PATCH | `/api/collisions/:id` | Update vertices or type |
| DELETE | `/api/collisions/:id` | Delete collision shape |

### AI Generation

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/generate/prompt` | User description + color map → OpenAI → processed prompt |
| POST | `/api/generate/image` | Processed prompt + sketch image + levelId + area (x, y, width, height) → backend composes input image (sketch + overlapping tiles) → NanoBanana → new tile saved at specified position |

Spatial pagination on tiles and collisions: query parameter `?viewport=x1,y1,x2,y2` returns only objects intersecting the given area.

## Canvas Navigation

| Action | Control |
|--------|---------|
| Pan | Middle mouse button or Space + drag (works in any tool) |
| Zoom | Scroll wheel, zooms to cursor position (Figma/Miro style), range 10%–500% |
| Tile loading | Lazy: only viewport + 1 screen margin loaded. Others show placeholder (frame + thumbnail). |

## Collision Drawing Flow

1. Switch to Collision Polygon tool (📐)
2. Select collision type: WALL, HAZARD, or WATER
3. Click points to define polygon vertices
4. Close polygon by clicking first point or double-clicking
5. Vertices are draggable for editing after creation
6. Auto-save: closed polygon immediately saved to PostgreSQL (debounced PATCH on vertex edits)

In the editor, collision shapes are rendered as semi-transparent colored overlays. In the game, they will be invisible — the player sees only the AI-generated art but interacts with the collision geometry.

## Out of Scope (Future Iterations)

- Game engine / player character / physics
- API endpoints for game runtime (serving tiles and collisions to the game client)
- Enemies, animated objects, interactive elements
- Minimap
- Undo/redo
- Multi-user collaboration
- Authentication / user accounts
- Tile merging / slicing for game optimization
