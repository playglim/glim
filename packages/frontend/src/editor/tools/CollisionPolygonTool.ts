import { Graphics } from 'pixi.js';
import { BaseTool, type ToolEvent } from './BaseTool.js';
import type { CollisionLayer } from '../CollisionLayer.js';
import type { CollisionType } from '@embers/shared';
import { COLLISION_DISPLAY } from '@embers/shared';

export class CollisionPolygonTool extends BaseTool {
  private vertices: [number, number][] = [];
  private previewGraphics: Graphics;
  private collisionLayer: CollisionLayer;
  private getCollisionType: () => CollisionType;
  private onPolygonComplete: (type: CollisionType, vertices: [number, number][]) => void;
  private readonly snapDistance = 10;

  constructor(editor: any, uiLayer: any, collisionLayer: CollisionLayer,
    getCollisionType: () => CollisionType,
    onPolygonComplete: (type: CollisionType, vertices: [number, number][]) => void) {
    super(editor);
    this.previewGraphics = new Graphics();
    uiLayer.addChild(this.previewGraphics);
    this.collisionLayer = collisionLayer;
    this.getCollisionType = getCollisionType;
    this.onPolygonComplete = onPolygonComplete;
  }

  onPointerDown(e: ToolEvent): void {
    if (e.button !== 0) return;
    if (this.vertices.length >= 3) {
      const [fx, fy] = this.vertices[0];
      if (Math.hypot(e.worldX - fx, e.worldY - fy) < this.snapDistance / this.editor.viewport.zoom) {
        this.completePolygon();
        return;
      }
    }
    this.vertices.push([e.worldX, e.worldY]);
    this.drawPreview(e.worldX, e.worldY);
  }

  onPointerMove(e: ToolEvent): void {
    if (this.vertices.length > 0) this.drawPreview(e.worldX, e.worldY);
  }

  private drawPreview(mouseX: number, mouseY: number): void {
    this.previewGraphics.clear();
    const type = this.getCollisionType();
    const color = COLLISION_DISPLAY[type].color;
    if (this.vertices.length === 0) return;

    this.previewGraphics.moveTo(this.vertices[0][0], this.vertices[0][1]);
    for (let i = 1; i < this.vertices.length; i++) {
      this.previewGraphics.lineTo(this.vertices[i][0], this.vertices[i][1]);
    }
    this.previewGraphics.lineTo(mouseX, mouseY);
    this.previewGraphics.stroke({ color, width: 2, alpha: 0.7 });

    for (const [vx, vy] of this.vertices) {
      this.previewGraphics.circle(vx, vy, 5 / this.editor.viewport.zoom).fill({ color: 0xffffff });
    }
  }

  private completePolygon(): void {
    this.onPolygonComplete(this.getCollisionType(), [...this.vertices]);
    this.vertices = [];
    this.previewGraphics.clear();
  }

  onActivate(): void { this.editor.app.canvas.style.cursor = 'crosshair'; }
  onDeactivate(): void { this.vertices = []; this.previewGraphics.clear(); this.editor.app.canvas.style.cursor = 'default'; }
}
