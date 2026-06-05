import { Container, Graphics, Text, Rectangle } from 'pixi.js';
import { BaseTool, type ToolEvent } from './BaseTool.js';
import { getRegionDimensions, type OutputSizeKey, type RegionScaleKey } from '@playglim/shared';

const BORDER_COLOR = 0xf59e0b;
const CLOSE_BTN_RADIUS = 12;
const CLOSE_BTN_BG = 0x222e3c;
const CLOSE_BTN_X_COLOR = 0xffffff;
const DASH_LENGTH = 8;
const GAP_LENGTH = 6;
const SPINNER_RADIUS = 24;
const SPINNER_COLOR = 0xf59e0b;

export class SelectAreaTool extends BaseTool {
  private uiLayer: Container;
  private getOutputSize: () => OutputSizeKey;
  private getRegionScale: () => RegionScaleKey;
  private onSelected: (area: { x: number; y: number; width: number; height: number }) => void;
  private onCleared: () => void;

  /** The active region container (null when no region is placed) */
  private regionContainer: Container | null = null;
  private borderGraphics: Graphics | null = null;
  private sketchGraphics: Graphics | null = null;
  private dimensionsLabel: Text | null = null;
  private closeBtn: Container | null = null;

  /** Spinner elements for generation loading state */
  private spinnerContainer: Container | null = null;
  private spinnerGraphics: Graphics | null = null;
  private spinnerAngle = 0;
  private spinnerTickerFn: (() => void) | null = null;

  /** Whether the region is locked (during generation) */
  private locked = false;

  /** Region world position and size */
  private regionX = 0;
  private regionY = 0;
  private regionW = 0;
  private regionH = 0;

  /** Dragging state */
  private dragging = false;
  private dragOffsetX = 0;
  private dragOffsetY = 0;

  /** Whether the pointer is hovering over the close button */
  private hoveringClose = false;

  constructor(
    editor: any,
    uiLayer: Container,
    getOutputSize: () => OutputSizeKey,
    getRegionScale: () => RegionScaleKey,
    onSelected: (area: { x: number; y: number; width: number; height: number }) => void,
    onCleared: () => void,
  ) {
    super(editor);
    this.uiLayer = uiLayer;
    this.getOutputSize = getOutputSize;
    this.getRegionScale = getRegionScale;
    this.onSelected = onSelected;
    this.onCleared = onCleared;
  }

  // ---- public API ----

  getSketchGraphics(): Graphics | null {
    return this.sketchGraphics;
  }

  getRegionBounds(): { x: number; y: number; width: number; height: number } | null {
    if (!this.regionContainer) return null;
    return { x: this.regionX, y: this.regionY, width: this.regionW, height: this.regionH };
  }

  clearSketch(): void {
    if (!this.sketchGraphics) return;
    this.sketchGraphics.removeChildren();
    this.sketchGraphics.clear();
  }

  /** Export sketch as base64 PNG at exact region dimensions */
  async exportSketchBase64(): Promise<string | undefined> {
    if (!this.sketchGraphics || !this.regionContainer) return undefined;
    if (this.sketchGraphics.children.length === 0) return undefined;

    const app = this.editor.app;

    // Generate a texture covering exactly the region area in sketchGraphics local space
    const texture = app.renderer.generateTexture({
      target: this.sketchGraphics,
      frame: new Rectangle(0, 0, this.regionW, this.regionH),
    });

    const canvas = app.renderer.extract.canvas(texture) as HTMLCanvasElement;
    texture.destroy(true);

    const dataUrl = canvas.toDataURL('image/png');
    return dataUrl.split(',')[1];
  }

  setLocked(locked: boolean): void {
    this.locked = locked;
    if (this.closeBtn) this.closeBtn.visible = !locked;
    if (locked) {
      this.showSpinner();
    } else {
      this.hideSpinner();
    }
  }

  private showSpinner(): void {
    if (!this.regionContainer || this.spinnerContainer) return;
    this.spinnerContainer = new Container();
    this.spinnerContainer.x = this.regionW / 2;
    this.spinnerContainer.y = this.regionH / 2;

    // Semi-transparent backdrop
    const backdrop = new Graphics();
    backdrop.rect(-this.regionW / 2, -this.regionH / 2, this.regionW, this.regionH)
      .fill({ color: 0x000000, alpha: 0.3 });
    this.spinnerContainer.addChild(backdrop);

    // Spinner arc
    this.spinnerGraphics = new Graphics();
    this.drawSpinnerArc();
    this.spinnerContainer.addChild(this.spinnerGraphics);

    this.regionContainer.addChild(this.spinnerContainer);

    // Animate
    this.spinnerAngle = 0;
    this.spinnerTickerFn = () => {
      this.spinnerAngle += 0.08;
      if (this.spinnerGraphics) {
        this.spinnerGraphics.rotation = this.spinnerAngle;
      }
    };
    this.editor.app.ticker.add(this.spinnerTickerFn);
  }

  private drawSpinnerArc(): void {
    if (!this.spinnerGraphics) return;
    this.spinnerGraphics.clear();
    const r = SPINNER_RADIUS;
    // Draw 270-degree arc
    const startAngle = 0;
    const endAngle = Math.PI * 1.5;
    const segments = 32;
    for (let i = 0; i < segments; i++) {
      const a1 = startAngle + (endAngle - startAngle) * (i / segments);
      const a2 = startAngle + (endAngle - startAngle) * ((i + 1) / segments);
      this.spinnerGraphics.moveTo(Math.cos(a1) * r, Math.sin(a1) * r);
      this.spinnerGraphics.lineTo(Math.cos(a2) * r, Math.sin(a2) * r);
      this.spinnerGraphics.stroke({ color: SPINNER_COLOR, width: 3, alpha: 0.5 + 0.5 * (i / segments) });
    }
  }

  private hideSpinner(): void {
    if (this.spinnerTickerFn) {
      this.editor.app.ticker.remove(this.spinnerTickerFn);
      this.spinnerTickerFn = null;
    }
    if (this.spinnerContainer && this.regionContainer) {
      this.regionContainer.removeChild(this.spinnerContainer);
      this.spinnerContainer.destroy({ children: true });
      this.spinnerContainer = null;
      this.spinnerGraphics = null;
    }
  }

  removeRegion(): void {
    if (this.locked) return;
    this.hideSpinner();
    if (this.regionContainer) {
      this.uiLayer.removeChild(this.regionContainer);
      this.regionContainer.destroy({ children: true });
      this.regionContainer = null;
      this.borderGraphics = null;
      this.sketchGraphics = null;
      this.dimensionsLabel = null;
      this.closeBtn = null;
    }
    this.onCleared();
  }

  // ---- tool lifecycle ----

  onActivate(): void {
    this.editor.app.canvas.style.cursor = 'crosshair';
  }

  onDeactivate(): void {
    this.editor.app.canvas.style.cursor = 'default';
    // Keep the region visible even when switching tools
  }

  // ---- pointer events ----

  /** Whether the last pointerDown was handled by this tool (vs passed through for panning) */
  private handled = false;

  onPointerDown(e: ToolEvent): void {
    if (e.button !== 0) return;
    this.handled = false;

    // When locked (generating), absorb clicks inside the region but do nothing
    if (this.locked && this.regionContainer && this.isInsideRegion(e.worldX, e.worldY)) {
      this.handled = true;
      return;
    }

    // Check if clicking the close button
    if (this.regionContainer && !this.locked && this.isOverCloseButton(e.worldX, e.worldY)) {
      this.removeRegion();
      this.handled = true;
      return;
    }

    // Check if clicking inside existing region -> start drag
    if (this.regionContainer && !this.locked && this.isInsideRegion(e.worldX, e.worldY)) {
      this.dragging = true;
      this.dragOffsetX = e.worldX - this.regionX;
      this.dragOffsetY = e.worldY - this.regionY;
      this.editor.app.canvas.style.cursor = 'grabbing';
      this.handled = true;
      return;
    }

    // No region exists — create one
    if (!this.regionContainer) {
      this.placeRegion(e.worldX, e.worldY);
      this.handled = true;
      return;
    }

    // Region exists but click is outside — don't handle, let canvas pan
  }

  /** Returns true if the tool consumed the last pointerDown event */
  didHandle(): boolean {
    return this.handled;
  }

  onPointerMove(e: ToolEvent): void {
    if (this.dragging) {
      this.regionX = e.worldX - this.dragOffsetX;
      this.regionY = e.worldY - this.dragOffsetY;
      this.updateRegionPosition();
      this.notifySelected();
      return;
    }

    // Update cursor based on hover
    if (this.regionContainer) {
      if (this.isOverCloseButton(e.worldX, e.worldY)) {
        if (!this.hoveringClose) {
          this.hoveringClose = true;
          this.editor.app.canvas.style.cursor = 'pointer';
        }
      } else if (this.isInsideRegion(e.worldX, e.worldY)) {
        this.hoveringClose = false;
        this.editor.app.canvas.style.cursor = 'grab';
      } else {
        this.hoveringClose = false;
        this.editor.app.canvas.style.cursor = 'crosshair';
      }
    }
  }

  onPointerUp(_e: ToolEvent): void {
    if (this.dragging) {
      this.dragging = false;
      this.editor.app.canvas.style.cursor = 'crosshair';
    }
  }

  // ---- internal ----

  private placeRegion(worldX: number, worldY: number): void {
    const outputSize = this.getOutputSize();
    const scale = this.getRegionScale();
    const dims = getRegionDimensions(outputSize, scale);

    this.regionW = dims.width;
    this.regionH = dims.height;
    // Center on click position
    this.regionX = worldX - dims.width / 2;
    this.regionY = worldY - dims.height / 2;

    // Create the container
    this.regionContainer = new Container();

    // Sketch graphics (clipped to region)
    this.sketchGraphics = new Graphics();
    this.regionContainer.addChild(this.sketchGraphics);

    // Dashed border
    this.borderGraphics = new Graphics();
    this.drawDashedBorder();
    this.regionContainer.addChild(this.borderGraphics);

    // Dimensions label
    const labelText = `${dims.width} \u00d7 ${dims.height}`;
    this.dimensionsLabel = new Text({
      text: labelText,
      style: {
        fontFamily: 'monospace',
        fontSize: 14,
        fill: 0xf59e0b,
        align: 'center',
      },
    });
    this.dimensionsLabel.anchor.set(0.5, 0);
    this.dimensionsLabel.x = dims.width / 2;
    this.dimensionsLabel.y = dims.height + 6;
    this.regionContainer.addChild(this.dimensionsLabel);

    // Close button (top-right corner)
    this.closeBtn = this.createCloseButton();
    this.closeBtn.x = dims.width;
    this.closeBtn.y = 0;
    this.regionContainer.addChild(this.closeBtn);

    this.updateRegionPosition();
    this.uiLayer.addChild(this.regionContainer);
    this.notifySelected();
  }

  private drawDashedBorder(): void {
    if (!this.borderGraphics) return;
    this.borderGraphics.clear();
    const w = this.regionW;
    const h = this.regionH;
    const lineWidth = 2 / this.editor.viewport.zoom;

    // Draw dashed rectangle (4 sides)
    this.drawDashedLine(this.borderGraphics, 0, 0, w, 0, lineWidth);
    this.drawDashedLine(this.borderGraphics, w, 0, w, h, lineWidth);
    this.drawDashedLine(this.borderGraphics, w, h, 0, h, lineWidth);
    this.drawDashedLine(this.borderGraphics, 0, h, 0, 0, lineWidth);
  }

  private drawDashedLine(g: Graphics, x1: number, y1: number, x2: number, y2: number, lineWidth: number): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const nx = dx / len;
    const ny = dy / len;
    let d = 0;
    let drawing = true;
    while (d < len) {
      const segLen = drawing ? DASH_LENGTH / this.editor.viewport.zoom : GAP_LENGTH / this.editor.viewport.zoom;
      const end = Math.min(d + segLen, len);
      if (drawing) {
        g.moveTo(x1 + nx * d, y1 + ny * d);
        g.lineTo(x1 + nx * end, y1 + ny * end);
        g.stroke({ color: BORDER_COLOR, width: lineWidth, alpha: 0.8 });
      }
      d = end;
      drawing = !drawing;
    }
  }

  private createCloseButton(): Container {
    const btn = new Container();
    const bg = new Graphics();
    bg.circle(0, 0, CLOSE_BTN_RADIUS).fill({ color: CLOSE_BTN_BG, alpha: 0.9 });
    bg.circle(0, 0, CLOSE_BTN_RADIUS).stroke({ color: BORDER_COLOR, width: 1.5, alpha: 0.8 });
    btn.addChild(bg);

    const xMark = new Graphics();
    const s = 5; // half-size of X
    xMark.moveTo(-s, -s).lineTo(s, s).stroke({ color: CLOSE_BTN_X_COLOR, width: 2 });
    xMark.moveTo(s, -s).lineTo(-s, s).stroke({ color: CLOSE_BTN_X_COLOR, width: 2 });
    btn.addChild(xMark);

    return btn;
  }

  private updateRegionPosition(): void {
    if (!this.regionContainer) return;
    this.regionContainer.x = this.regionX;
    this.regionContainer.y = this.regionY;
  }

  private notifySelected(): void {
    this.onSelected({
      x: this.regionX,
      y: this.regionY,
      width: this.regionW,
      height: this.regionH,
    });
  }

  private isInsideRegion(wx: number, wy: number): boolean {
    return (
      wx >= this.regionX &&
      wx <= this.regionX + this.regionW &&
      wy >= this.regionY &&
      wy <= this.regionY + this.regionH
    );
  }

  private isOverCloseButton(wx: number, wy: number): boolean {
    if (!this.closeBtn) return false;
    const cx = this.regionX + this.regionW;
    const cy = this.regionY;
    const dx = wx - cx;
    const dy = wy - cy;
    // Use a slightly larger hit area than the visual radius
    return dx * dx + dy * dy <= (CLOSE_BTN_RADIUS * 1.5) ** 2;
  }
}
