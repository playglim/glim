import { Graphics } from 'pixi.js';
import { BaseTool, type ToolEvent } from './BaseTool.js';
import type { SelectAreaTool } from './SelectAreaTool.js';

export class SketchBrushTool extends BaseTool {
  private drawing = false;
  private selectAreaTool: SelectAreaTool;
  private getColor: () => string;
  private getBrushSize: () => number;
  private currentPath: Graphics | null = null;

  constructor(editor: any, selectAreaTool: SelectAreaTool, getColor: () => string, getBrushSize: () => number) {
    super(editor);
    this.selectAreaTool = selectAreaTool;
    this.getColor = getColor;
    this.getBrushSize = getBrushSize;
  }

  onPointerDown(e: ToolEvent): void {
    if (e.button !== 0) return;
    const bounds = this.selectAreaTool.getRegionBounds();
    if (!bounds) return;
    const g = this.selectAreaTool.getSketchGraphics();
    if (!g) return;

    this.drawing = true;
    const clamped = this.clampToRegion(e.worldX, e.worldY, bounds);
    const lx = clamped.x - bounds.x;
    const ly = clamped.y - bounds.y;

    // Start a new path as a child Graphics so each stroke is independent
    this.currentPath = new Graphics();
    g.addChild(this.currentPath);
    const color = parseInt(this.getColor().replace('#', ''), 16);
    const size = this.getBrushSize();
    this.currentPath.moveTo(lx, ly);
    // Draw a dot at the start point
    this.currentPath.circle(lx, ly, size / 2).fill({ color, alpha: 1 });
    this.currentPath.moveTo(lx, ly);
    (this.currentPath as any)._strokeColor = color;
    (this.currentPath as any)._strokeSize = size;
  }

  onPointerMove(e: ToolEvent): void {
    if (!this.drawing || !this.currentPath) return;
    const bounds = this.selectAreaTool.getRegionBounds();
    if (!bounds) { this.drawing = false; return; }

    const clamped = this.clampToRegion(e.worldX, e.worldY, bounds);
    const lx = clamped.x - bounds.x;
    const ly = clamped.y - bounds.y;

    const color = (this.currentPath as any)._strokeColor;
    const size = (this.currentPath as any)._strokeSize;
    this.currentPath.lineTo(lx, ly);
    this.currentPath.stroke({ color, width: size, alpha: 1, cap: 'round', join: 'round' });
    this.currentPath.moveTo(lx, ly);
  }

  onPointerUp(): void {
    this.drawing = false;
    this.currentPath = null;
  }

  onActivate(): void {
    this.editor.app.canvas.style.cursor = 'crosshair';
  }

  onDeactivate(): void {
    this.editor.app.canvas.style.cursor = 'default';
  }

  private clampToRegion(
    wx: number, wy: number,
    bounds: { x: number; y: number; width: number; height: number },
  ): { x: number; y: number } {
    return {
      x: Math.max(bounds.x, Math.min(bounds.x + bounds.width, wx)),
      y: Math.max(bounds.y, Math.min(bounds.y + bounds.height, wy)),
    };
  }
}
