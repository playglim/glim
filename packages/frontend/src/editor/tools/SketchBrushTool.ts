import { BaseTool, type ToolEvent } from './BaseTool.js';
import type { SketchLayer } from '../SketchLayer.js';

export class SketchBrushTool extends BaseTool {
  private drawing = false;
  private currentStroke: { x: number; y: number }[] = [];
  private sketchLayer: SketchLayer;
  private getColor: () => string;

  constructor(editor: any, sketchLayer: SketchLayer, getColor: () => string) {
    super(editor);
    this.sketchLayer = sketchLayer;
    this.getColor = getColor;
  }

  onPointerDown(e: ToolEvent): void {
    if (e.button !== 0) return;
    this.drawing = true;
    this.currentStroke = [{ x: e.worldX, y: e.worldY }];
  }
  onPointerMove(e: ToolEvent): void {
    if (!this.drawing) return;
    this.currentStroke.push({ x: e.worldX, y: e.worldY });
    if (this.currentStroke.length >= 2) {
      const last = this.currentStroke.slice(-2);
      this.sketchLayer.drawStroke(last, this.getColor());
    }
  }
  onPointerUp(): void { this.drawing = false; this.currentStroke = []; }
  onActivate(): void { this.editor.app.canvas.style.cursor = 'crosshair'; }
  onDeactivate(): void { this.editor.app.canvas.style.cursor = 'default'; }
}
