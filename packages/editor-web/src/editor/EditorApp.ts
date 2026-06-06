import { Application, Container, Graphics } from 'pixi.js';
import { Viewport } from './Viewport.js';
import { TileLayer } from './TileLayer.js';
import { CollisionLayer } from './CollisionLayer.js';
import { PanTool } from './tools/PanTool.js';
import { SelectAreaTool } from './tools/SelectAreaTool.js';
import { SketchBrushTool } from './tools/SketchBrushTool.js';
import { CollisionPolygonTool } from './tools/CollisionPolygonTool.js';
import { PlaceSpawnTool } from './tools/PlaceSpawnTool.js';
import type { BaseTool } from './tools/BaseTool.js';
import { layerVis, type ToolType, type CollisionShapeType, type LayerChannelVisibility } from '../stores/editor.store.js';
import type { CollisionType, OutputSizeKey, RegionScaleKey } from '@playglim/shared';

export class EditorApp {
  readonly app: Application;
  readonly viewport: Viewport;

  readonly tilesRoot: Container;
  readonly collisionRoot: Container;
  readonly uiLayer: Container;

  private layerTileContainers = new Map<string, Container>();
  private layerCollisionContainers = new Map<string, Container>();

  private gridGraphics: Graphics;

  tileLayerManager!: TileLayer;
  collisionLayerManager!: CollisionLayer;
  private spawnMarker?: Graphics;

  private tools = new Map<string, BaseTool>();
  private activeTool: BaseTool | null = null;
  private initialized = false;

  constructor() {
    this.app = new Application();
    this.viewport = new Viewport();

    this.tilesRoot = new Container();
    this.tilesRoot.zIndex = 0;
    this.tilesRoot.sortableChildren = true;

    this.collisionRoot = new Container();
    this.collisionRoot.zIndex = 1;
    this.collisionRoot.sortableChildren = true;

    this.uiLayer = new Container();
    this.uiLayer.zIndex = 2;

    this.gridGraphics = new Graphics();
  }

  async init(container: HTMLElement): Promise<void> {
    await this.app.init({
      background: '#131a23',
      resizeTo: container,
      antialias: true,
      eventFeatures: {
        move: true,
        click: true,
        wheel: true,
        globalMove: true,
      },
    });

    container.appendChild(this.app.canvas);

    this.viewport.container.addChild(this.tilesRoot);
    this.viewport.container.addChild(this.collisionRoot);
    this.viewport.container.addChild(this.uiLayer);
    this.app.stage.addChild(this.viewport.container);

    this.drawGrid();
    this.viewport.container.addChildAt(this.gridGraphics, 0);

    this.setupInput();
    this.initialized = true;
  }

  private drawGrid(): void {
    this.gridGraphics.clear();
    const gridSize = 40;
    const extent = 10000;
    for (let x = -extent; x <= extent; x += gridSize) {
      for (let y = -extent; y <= extent; y += gridSize) {
        this.gridGraphics.circle(x, y, 1).fill({ color: 0x222e3c });
      }
    }
  }

  isPanning = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private spaceDown = false;

  private setupInput(): void {
    const canvas = this.app.canvas;

    // Wheel zoom
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
      const rect = canvas.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      this.viewport.setZoom(this.viewport.zoom * zoomFactor, screenX, screenY);
      this.onViewportChange?.();
    }, { passive: false });

    // Middle mouse or space+drag pan
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 1 || (e.button === 0 && this.spaceDown)) {
        this.isPanning = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (this.isPanning) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.viewport.pan(dx, dy);
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.onViewportChange?.();
      }

      const rect = canvas.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      const world = this.viewport.screenToWorld(screenX, screenY);
      this.onCursorMove?.(world.x, world.y);
    });

    canvas.addEventListener('pointerup', () => {
      this.isPanning = false;
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        this.spaceDown = true;
        canvas.style.cursor = 'grab';
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.spaceDown = false;
        canvas.style.cursor = 'default';
      }
    });
  }

  onViewportChange?: () => void;
  onCursorMove?: (worldX: number, worldY: number) => void;

  private selectAreaTool!: SelectAreaTool;

  /** Ids of the current level's layers, maintained by syncLayers. Used to refuse
   *  late async work (tile loads, shape adds) targeting deleted or stale layers. */
  private liveLayerIds = new Set<string>();

  private isLayerLive = (layerId: string): boolean => this.liveLayerIds.has(layerId);

  private getTileContainer = (layerId: string): Container => {
    let c = this.layerTileContainers.get(layerId);
    if (!c) {
      c = new Container();
      this.layerTileContainers.set(layerId, c);
      this.tilesRoot.addChild(c);
    }
    return c;
  };

  private getCollisionContainer = (layerId: string): Container => {
    let c = this.layerCollisionContainers.get(layerId);
    if (!c) {
      c = new Container();
      this.layerCollisionContainers.set(layerId, c);
      this.collisionRoot.addChild(c);
    }
    return c;
  };

  initLayers(
    getSketchColor: () => string,
    getBrushSize: () => number,
    getOutputSize: () => OutputSizeKey,
    getRegionScale: () => RegionScaleKey,
    getCollisionType: () => CollisionType,
    getCollisionShapeType: () => CollisionShapeType,
    onAreaSelected: (area: { x: number; y: number; width: number; height: number }) => void,
    onAreaCleared: () => void,
    onPolygonComplete: (type: CollisionType, vertices: [number, number][]) => void,
    onShapeDelete: (id: string) => void,
    onShapeUpdate: (id: string, vertices: [number, number][]) => void,
  ): void {
    this.tileLayerManager = new TileLayer(this.getTileContainer, this.isLayerLive);
    this.collisionLayerManager = new CollisionLayer(this.getCollisionContainer, this.isLayerLive);
    this.collisionLayerManager.onShapeDelete = onShapeDelete;
    this.collisionLayerManager.onShapeUpdate = onShapeUpdate;

    this.selectAreaTool = new SelectAreaTool(
      this, this.uiLayer, getOutputSize, getRegionScale, onAreaSelected, onAreaCleared,
    );

    this.tools.set('pan', new PanTool(this));
    this.tools.set('select-area', this.selectAreaTool);
    this.tools.set('sketch-brush', new SketchBrushTool(this, this.selectAreaTool, getSketchColor, getBrushSize));
    this.tools.set('collision-polygon', new CollisionPolygonTool(
      this, this.uiLayer, this.collisionLayerManager, getCollisionType, getCollisionShapeType, onPolygonComplete,
    ));
    this.tools.set('place-spawn', new PlaceSpawnTool(this));

    const canvas = this.app.canvas;

    /** Whether fallback-panning is active (click outside region in select-area mode) */
    let fallbackPanning = false;
    let fallbackLastX = 0;
    let fallbackLastY = 0;

    canvas.addEventListener('pointerdown', (e) => {
      if (this.isPanning) return;
      if (e.button === 1) return;
      const rect = canvas.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      const world = this.viewport.screenToWorld(screenX, screenY);

      const toolEvent = {
        screenX: e.clientX, screenY: e.clientY,
        worldX: world.x, worldY: world.y,
        button: e.button, originalEvent: e,
      };
      this.activeTool?.onPointerDown?.(toolEvent);

      // If select-area tool didn't handle it (click outside region), start panning
      if (this.activeTool === this.selectAreaTool && !this.selectAreaTool.didHandle()) {
        fallbackPanning = true;
        fallbackLastX = e.clientX;
        fallbackLastY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = 'grabbing';
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (this.isPanning) return;

      if (fallbackPanning) {
        const dx = e.clientX - fallbackLastX;
        const dy = e.clientY - fallbackLastY;
        this.viewport.pan(dx, dy);
        fallbackLastX = e.clientX;
        fallbackLastY = e.clientY;
        this.onViewportChange?.();
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      const world = this.viewport.screenToWorld(screenX, screenY);
      this.activeTool?.onPointerMove?.({
        screenX: e.clientX, screenY: e.clientY,
        worldX: world.x, worldY: world.y,
        button: e.button, originalEvent: e,
      });
    });

    canvas.addEventListener('pointerup', (e) => {
      if (fallbackPanning) {
        fallbackPanning = false;
        canvas.style.cursor = 'crosshair';
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;
      const world = this.viewport.screenToWorld(screenX, screenY);
      this.activeTool?.onPointerUp?.({
        screenX: e.clientX, screenY: e.clientY,
        worldX: world.x, worldY: world.y,
        button: e.button, originalEvent: e,
      });
    });
  }

  getSelectAreaTool(): SelectAreaTool {
    return this.selectAreaTool;
  }

  async exportSketchBase64(): Promise<string | undefined> {
    return this.selectAreaTool?.exportSketchBase64();
  }

  setActiveTool(toolId: ToolType): void {
    this.activeTool?.onDeactivate?.();
    this.activeTool = this.tools.get(toolId) ?? null;
    this.activeTool?.onActivate?.();
    this.collisionLayerManager?.setCloseButtonsVisible(toolId === 'collision-polygon');
  }

  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private currentLevelId: string | null = null;

  refreshTiles(): void {
    if (!this.currentLevelId) return;
    const { width, height } = this.app.screen;
    const bounds = this.viewport.getVisibleBounds(width, height);
    this.tileLayerManager.updateVisibleTiles(this.currentLevelId, bounds);
  }

  refreshTilesDebounced(): void {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => this.refreshTiles(), 150);
  }

  /**
   * Syncs per-layer container visibility, opacity, and z-ordering from the store state.
   * If any layers have been removed from the DB, their containers are destroyed here
   * (children included) and the managers prune the entries that pointed into them.
   */
  syncLayers(
    layers: Array<{ id: string; order: number; opacity: number }>,
    visibility: Record<string, LayerChannelVisibility>,
  ): void {
    const liveIds = new Set(layers.map((l) => l.id));
    this.liveLayerIds = liveIds;
    let hadStale = false;

    for (const [id, c] of this.layerTileContainers) {
      if (!liveIds.has(id)) {
        c.destroy({ children: true });
        this.layerTileContainers.delete(id);
        hadStale = true;
      }
    }
    for (const [id, c] of this.layerCollisionContainers) {
      if (!liveIds.has(id)) {
        c.destroy({ children: true });
        this.layerCollisionContainers.delete(id);
        hadStale = true;
      }
    }

    // Prune manager entries that pointed into the destroyed containers; content on
    // live layers stays loaded. Deleted-layer content is gone from the DB (cascade).
    if (hadStale) {
      this.tileLayerManager?.pruneDestroyed();
      this.collisionLayerManager?.pruneDestroyed();
    }

    for (const layer of layers) {
      const v = layerVis(visibility, layer.id);
      const tc = this.getTileContainer(layer.id);
      tc.zIndex = layer.order;
      tc.alpha = layer.opacity;
      tc.visible = v.group && v.tiles;
      const cc = this.getCollisionContainer(layer.id);
      cc.zIndex = layer.order;
      cc.visible = v.group && v.collision;
    }
  }

  setCurrentLevel(levelId: string | null): void {
    if (this.currentLevelId === levelId) return;
    this.currentLevelId = levelId;
    this.liveLayerIds = new Set();

    // Clear managers before destroying containers to prevent dangling references.
    this.tileLayerManager?.clear();
    this.collisionLayerManager?.clear();

    // Destroy all per-layer containers for clean slate per level.
    for (const [, c] of this.layerTileContainers) c.destroy({ children: true });
    this.layerTileContainers.clear();
    for (const [, c] of this.layerCollisionContainers) c.destroy({ children: true });
    this.layerCollisionContainers.clear();

    if (levelId) this.refreshTiles();
  }

  renderSpawnMarker(x: number, y: number): void {
    if (!this.spawnMarker) {
      this.spawnMarker = new Graphics();
      this.spawnMarker.zIndex = 3;
      this.uiLayer.addChild(this.spawnMarker);
    }
    this.spawnMarker.clear();
    this.spawnMarker.circle(0, 0, 12).fill({ color: 0xfacc15, alpha: 0.85 }).stroke({ color: 0xffffff, width: 2 });
    this.spawnMarker.moveTo(-16, 0).lineTo(16, 0).stroke({ color: 0xffffff, width: 1 });
    this.spawnMarker.moveTo(0, -16).lineTo(0, 16).stroke({ color: 0xffffff, width: 1 });
    this.spawnMarker.position.set(x, y);
  }

  destroy(): void {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    if (this.initialized) this.app.destroy(true);
  }
}
