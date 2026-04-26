import { BaseTool, type ToolEvent } from './BaseTool.js';

export class PanTool extends BaseTool {
  private dragging = false;
  private lastX = 0;
  private lastY = 0;

  onPointerDown(e: ToolEvent): void {
    this.dragging = true;
    this.lastX = e.screenX;
    this.lastY = e.screenY;
  }
  onPointerMove(e: ToolEvent): void {
    if (!this.dragging) return;
    const dx = e.screenX - this.lastX;
    const dy = e.screenY - this.lastY;
    this.editor.viewport.pan(dx, dy);
    this.lastX = e.screenX;
    this.lastY = e.screenY;
    this.editor.onViewportChange?.();
  }
  onPointerUp(): void { this.dragging = false; }
  onActivate(): void { this.editor.app.canvas.style.cursor = 'grab'; }
  onDeactivate(): void { this.editor.app.canvas.style.cursor = 'default'; }
}
