import { Graphics } from 'pixi.js';
import { BaseTool, type ToolEvent } from './BaseTool.js';
import { ASPECT_RATIOS, type AspectRatioKey } from '@embers/shared';

export class SelectAreaTool extends BaseTool {
  private dragging = false;
  private startX = 0;
  private startY = 0;
  private selectionRect: Graphics;
  private getAspectRatio: () => string;
  private onSelected: (area: { x: number; y: number; width: number; height: number }) => void;

  constructor(editor: any, uiLayer: any, getAspectRatio: () => string,
    onSelected: (area: { x: number; y: number; width: number; height: number }) => void) {
    super(editor);
    this.selectionRect = new Graphics();
    uiLayer.addChild(this.selectionRect);
    this.getAspectRatio = getAspectRatio;
    this.onSelected = onSelected;
  }

  onPointerDown(e: ToolEvent): void {
    if (e.button !== 0) return;
    this.dragging = true;
    this.startX = e.worldX;
    this.startY = e.worldY;
  }

  onPointerMove(e: ToolEvent): void {
    if (!this.dragging) return;
    let width = e.worldX - this.startX;
    let height = e.worldY - this.startY;

    const ratioKey = this.getAspectRatio();
    const ratio = ASPECT_RATIOS[ratioKey as AspectRatioKey];
    if (ratio) {
      const targetRatio = ratio.width / ratio.height;
      if (Math.abs(width) / Math.abs(height || 1) > targetRatio) {
        width = Math.sign(width) * Math.abs(height) * targetRatio;
      } else {
        height = Math.sign(height) * Math.abs(width) / targetRatio;
      }
    }

    this.selectionRect.clear();
    const x = width > 0 ? this.startX : this.startX + width;
    const y = height > 0 ? this.startY : this.startY + height;
    this.selectionRect
      .rect(x, y, Math.abs(width), Math.abs(height))
      .stroke({ color: 0xf59e0b, width: 2 / this.editor.viewport.zoom, alpha: 0.8 });
  }

  onPointerUp(e: ToolEvent): void {
    if (!this.dragging) return;
    this.dragging = false;
    let width = e.worldX - this.startX;
    let height = e.worldY - this.startY;

    const ratioKey = this.getAspectRatio();
    const ratio = ASPECT_RATIOS[ratioKey as AspectRatioKey];
    if (ratio) {
      const targetRatio = ratio.width / ratio.height;
      if (Math.abs(width) / Math.abs(height || 1) > targetRatio) {
        width = Math.sign(width) * Math.abs(height) * targetRatio;
      } else {
        height = Math.sign(height) * Math.abs(width) / targetRatio;
      }
    }

    if (Math.abs(width) > 10 && Math.abs(height) > 10) {
      this.onSelected({
        x: Math.min(this.startX, this.startX + width),
        y: Math.min(this.startY, this.startY + height),
        width: Math.abs(width), height: Math.abs(height),
      });
    } else { this.selectionRect.clear(); }
  }

  clearSelection(): void { this.selectionRect.clear(); }
  onActivate(): void { this.editor.app.canvas.style.cursor = 'crosshair'; }
  onDeactivate(): void { this.editor.app.canvas.style.cursor = 'default'; this.selectionRect.clear(); }
}
