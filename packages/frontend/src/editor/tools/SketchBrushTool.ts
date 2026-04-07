import { BaseTool, type ToolEvent } from './BaseTool.js';
import type { SelectAreaTool } from './SelectAreaTool.js';

export class SketchBrushTool extends BaseTool {
  private drawing = false;
  private currentStroke: { x: number; y: number }[] = [];
  private selectAreaTool: SelectAreaTool;
  private getColor: () => string;

  constructor(editor: any, selectAreaTool: SelectAreaTool, getColor: () => string) {
    super(editor);
    this.selectAreaTool = selectAreaTool;
    this.getColor = getColor;
  }

  onPointerDown(e: ToolEvent): void {
    if (e.button !== 0) return;
    const bounds = this.selectAreaTool.getRegionBounds();
    if (!bounds) return; // No active region — do nothing
    const clamped = this.clampToRegion(e.worldX, e.worldY, bounds);
    this.drawing = true;
    this.currentStroke = [clamped];
  }

  onPointerMove(e: ToolEvent): void {
    if (!this.drawing) return;
    const bounds = this.selectAreaTool.getRegionBounds();
    if (!bounds) { this.drawing = false; return; }

    const clamped = this.clampToRegion(e.worldX, e.worldY, bounds);
    this.currentStroke.push(clamped);

    if (this.currentStroke.length >= 2) {
      const last = this.currentStroke.slice(-2);
      const g = this.selectAreaTool.getSketchGraphics();
      if (g) {
        const color = this.getColor();
        const hexColor = parseInt(color.replace('#', ''), 16);
        // Convert from world coords to local region coords
        const localPoints = last.map((p) => ({
          x: p.x - bounds.x,
          y: p.y - bounds.y,
        }));
        g.moveTo(localPoints[0].x, localPoints[0].y);
        g.lineTo(localPoints[1].x, localPoints[1].y);
        g.stroke({ color: hexColor, width: 8, alpha: 0.6, cap: 'round', join: 'round' });
      }
    }
  }

  onPointerUp(): void {
    this.drawing = false;
    this.currentStroke = [];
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
