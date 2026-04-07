import { Application, Container, Graphics } from 'pixi.js';
import { Viewport } from './Viewport.js';

export class EditorApp {
  readonly app: Application;
  readonly viewport: Viewport;

  readonly tileLayer: Container;
  readonly sketchLayer: Container;
  readonly collisionLayer: Container;
  readonly uiLayer: Container;

  private gridGraphics: Graphics;

  constructor() {
    this.app = new Application();
    this.viewport = new Viewport();

    this.tileLayer = new Container();
    this.tileLayer.zIndex = 0;
    this.sketchLayer = new Container();
    this.sketchLayer.zIndex = 1;
    this.collisionLayer = new Container();
    this.collisionLayer.zIndex = 2;
    this.uiLayer = new Container();
    this.uiLayer.zIndex = 3;

    this.gridGraphics = new Graphics();
  }

  async init(container: HTMLElement): Promise<void> {
    await this.app.init({
      background: '#0f0d1a',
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

    this.viewport.container.addChild(this.tileLayer);
    this.viewport.container.addChild(this.sketchLayer);
    this.viewport.container.addChild(this.collisionLayer);
    this.viewport.container.addChild(this.uiLayer);
    this.app.stage.addChild(this.viewport.container);

    this.drawGrid();
    this.viewport.container.addChildAt(this.gridGraphics, 0);

    this.setupInput();
  }

  private drawGrid(): void {
    this.gridGraphics.clear();
    const gridSize = 40;
    const extent = 10000;
    for (let x = -extent; x <= extent; x += gridSize) {
      for (let y = -extent; y <= extent; y += gridSize) {
        this.gridGraphics.circle(x, y, 1).fill({ color: 0x1e1b2e });
      }
    }
  }

  private isPanning = false;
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

  destroy(): void {
    this.app.destroy(true);
  }
}
