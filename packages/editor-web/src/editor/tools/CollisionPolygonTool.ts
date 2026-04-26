import { Graphics } from 'pixi.js';
import { BaseTool, type ToolEvent } from './BaseTool.js';
import type { CollisionLayer, CollisionShapeEntry } from '../CollisionLayer.js';
import type { CollisionType } from '@playglim/shared';
import { COLLISION_DISPLAY } from '@playglim/shared';
import type { CollisionShapeType } from '../../stores/editor.store.js';

export class CollisionPolygonTool extends BaseTool {
  private vertices: [number, number][] = [];
  private previewGraphics: Graphics;
  private collisionLayer: CollisionLayer;
  private getCollisionType: () => CollisionType;
  private getShapeType: () => CollisionShapeType;
  private onPolygonComplete: (type: CollisionType, vertices: [number, number][]) => void;
  private readonly snapDistance = 10;

  // Rectangle / circle drawing state
  private drawStart: { x: number; y: number } | null = null;
  private isDrawing = false;

  // Drag state
  private dragging: CollisionShapeEntry | null = null;
  private dragStartWorld: { x: number; y: number } | null = null;
  private dragOriginalVertices: [number, number][] | null = null;
  private didDrag = false;

  constructor(
    editor: any, uiLayer: any, collisionLayer: CollisionLayer,
    getCollisionType: () => CollisionType,
    getShapeType: () => CollisionShapeType,
    onPolygonComplete: (type: CollisionType, vertices: [number, number][]) => void,
  ) {
    super(editor);
    this.previewGraphics = new Graphics();
    uiLayer.addChild(this.previewGraphics);
    this.collisionLayer = collisionLayer;
    this.getCollisionType = getCollisionType;
    this.getShapeType = getShapeType;
    this.onPolygonComplete = onPolygonComplete;
  }

  onPointerDown(e: ToolEvent): void {
    if (e.button !== 0) return;

    // Check close button first
    const closeHit = this.collisionLayer.hitTestCloseButton(e.worldX, e.worldY);
    if (closeHit) {
      this.collisionLayer.onShapeDelete?.(closeHit.data.id);
      this.collisionLayer.removeShape(closeHit.data.id);
      return;
    }

    // Check drag on existing shape
    const shapeHit = this.collisionLayer.hitTestShape(e.worldX, e.worldY);
    if (shapeHit) {
      this.dragging = shapeHit;
      this.dragStartWorld = { x: e.worldX, y: e.worldY };
      this.dragOriginalVertices = shapeHit.data.vertices.map(v => [v[0], v[1]] as [number, number]);
      this.didDrag = false;
      this.editor.app.canvas.style.cursor = 'grabbing';
      return;
    }

    const shapeType = this.getShapeType();

    if (shapeType === 'polygon') {
      this.handlePolygonDown(e);
    } else if (shapeType === 'rectangle' || shapeType === 'circle') {
      this.drawStart = { x: e.worldX, y: e.worldY };
      this.isDrawing = true;
    }
  }

  onPointerMove(e: ToolEvent): void {
    // Handle drag
    if (this.dragging && this.dragStartWorld && this.dragOriginalVertices) {
      this.didDrag = true;
      const dx = e.worldX - this.dragStartWorld.x;
      const dy = e.worldY - this.dragStartWorld.y;
      const newVertices: [number, number][] = this.dragOriginalVertices.map(
        ([vx, vy]) => [vx + dx, vy + dy],
      );
      this.collisionLayer.updateShape(this.dragging.data.id, newVertices);
      return;
    }

    // Update cursor based on hover
    if (!this.isDrawing && this.vertices.length === 0) {
      const closeHit = this.collisionLayer.hitTestCloseButton(e.worldX, e.worldY);
      if (closeHit) {
        this.editor.app.canvas.style.cursor = 'pointer';
        return;
      }
      const shapeHit = this.collisionLayer.hitTestShape(e.worldX, e.worldY);
      this.editor.app.canvas.style.cursor = shapeHit ? 'grab' : 'crosshair';
    }

    const shapeType = this.getShapeType();

    if (shapeType === 'polygon') {
      if (this.vertices.length > 0) this.drawPreview(e.worldX, e.worldY);
    } else if (this.isDrawing && this.drawStart) {
      this.drawShapePreview(e.worldX, e.worldY);
    }
  }

  onPointerUp(e: ToolEvent): void {
    // End drag
    if (this.dragging) {
      if (this.didDrag) {
        this.collisionLayer.onShapeUpdate?.(this.dragging.data.id, this.dragging.data.vertices);
      }
      this.dragging = null;
      this.dragStartWorld = null;
      this.dragOriginalVertices = null;
      this.didDrag = false;
      this.editor.app.canvas.style.cursor = 'crosshair';
      return;
    }

    const shapeType = this.getShapeType();

    if ((shapeType === 'rectangle' || shapeType === 'circle') && this.isDrawing && this.drawStart) {
      const vertices = shapeType === 'rectangle'
        ? this.buildRectangleVertices(this.drawStart.x, this.drawStart.y, e.worldX, e.worldY)
        : this.buildCircleVertices(this.drawStart.x, this.drawStart.y, e.worldX, e.worldY);

      if (vertices.length >= 3) {
        this.onPolygonComplete(this.getCollisionType(), vertices);
      }
      this.drawStart = null;
      this.isDrawing = false;
      this.previewGraphics.clear();
    }
  }

  private handlePolygonDown(e: ToolEvent): void {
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

  private drawShapePreview(mouseX: number, mouseY: number): void {
    this.previewGraphics.clear();
    if (!this.drawStart) return;
    const type = this.getCollisionType();
    const color = COLLISION_DISPLAY[type].color;
    const shapeType = this.getShapeType();

    const vertices = shapeType === 'rectangle'
      ? this.buildRectangleVertices(this.drawStart.x, this.drawStart.y, mouseX, mouseY)
      : this.buildCircleVertices(this.drawStart.x, this.drawStart.y, mouseX, mouseY);

    if (vertices.length < 3) return;

    this.previewGraphics.poly(vertices.flat()).fill({ color, alpha: 0.15 }).stroke({ color, width: 2, alpha: 0.7 });
  }

  private buildRectangleVertices(x1: number, y1: number, x2: number, y2: number): [number, number][] {
    return [
      [x1, y1],
      [x2, y1],
      [x2, y2],
      [x1, y2],
    ];
  }

  private buildCircleVertices(cx: number, cy: number, ex: number, ey: number): [number, number][] {
    const radius = Math.hypot(ex - cx, ey - cy);
    if (radius < 2) return [];
    const segments = 24;
    const vertices: [number, number][] = [];
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      vertices.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
    }
    return vertices;
  }

  private completePolygon(): void {
    this.onPolygonComplete(this.getCollisionType(), [...this.vertices]);
    this.vertices = [];
    this.previewGraphics.clear();
  }

  onActivate(): void { this.editor.app.canvas.style.cursor = 'crosshair'; }
  onDeactivate(): void {
    this.vertices = [];
    this.drawStart = null;
    this.isDrawing = false;
    this.dragging = null;
    this.dragStartWorld = null;
    this.dragOriginalVertices = null;
    this.didDrag = false;
    this.previewGraphics.clear();
    this.editor.app.canvas.style.cursor = 'default';
  }
}
