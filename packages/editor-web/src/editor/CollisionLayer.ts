import { Container, Graphics } from 'pixi.js';
import type { CollisionShape, CollisionType } from '@playglim/shared';
import { COLLISION_DISPLAY } from '@playglim/shared';

export interface CollisionShapeEntry {
  graphics: Graphics;
  closeBtn: Graphics;
  data: CollisionShape;
  container: Container;
}

export class CollisionLayer {
  private shapes = new Map<string, CollisionShapeEntry>();
  private _closeButtonsVisible = false;

  onShapeDelete?: (id: string) => void;
  onShapeUpdate?: (id: string, vertices: [number, number][]) => void;

  constructor(
    private readonly getLayerContainer: (layerId: string) => Container,
    private readonly isLayerLive: (layerId: string) => boolean,
  ) {}

  addShape(shape: CollisionShape): void {
    if (!this.isLayerLive(shape.layerId)) return;
    const container = this.getLayerContainer(shape.layerId);
    const display = COLLISION_DISPLAY[shape.type];
    const graphics = new Graphics();
    this.drawPolygon(graphics, shape.vertices, display.color);
    container.addChild(graphics);

    const closeBtn = new Graphics();
    this.drawCloseButton(closeBtn, shape.vertices);
    closeBtn.visible = this._closeButtonsVisible;
    container.addChild(closeBtn);

    this.shapes.set(shape.id, { graphics, closeBtn, data: shape, container });
  }

  updateShape(id: string, vertices: [number, number][]): void {
    const entry = this.shapes.get(id);
    if (!entry) return;
    entry.data.vertices = vertices;
    const display = COLLISION_DISPLAY[entry.data.type];
    entry.graphics.clear();
    this.drawPolygon(entry.graphics, vertices, display.color);
    entry.closeBtn.clear();
    this.drawCloseButton(entry.closeBtn, vertices);
  }

  removeShape(id: string): void {
    const entry = this.shapes.get(id);
    if (!entry) return;
    entry.container.removeChild(entry.graphics);
    entry.container.removeChild(entry.closeBtn);
    entry.graphics.destroy();
    entry.closeBtn.destroy();
    this.shapes.delete(id);
  }

  loadShapes(shapes: CollisionShape[]): void {
    this.clear();
    for (const shape of shapes) this.addShape(shape);
  }

  /** Drop entries whose container was destroyed (their layer was removed).
   *  Children were already destroyed together with the container. */
  pruneDestroyed(): void {
    for (const [id, entry] of this.shapes) {
      if (entry.container.destroyed) this.shapes.delete(id);
    }
  }

  clear(): void {
    for (const [, entry] of this.shapes) {
      entry.graphics.destroy();
      entry.closeBtn.destroy();
    }
    this.shapes.clear();
    // Containers themselves are managed by EditorApp; do not removeChildren here.
  }

  /** Returns the shape entry whose polygon contains the given world point, or undefined. */
  hitTestShape(worldX: number, worldY: number): CollisionShapeEntry | undefined {
    for (const [, entry] of this.shapes) {
      if (this.pointInPolygon(worldX, worldY, entry.data.vertices)) {
        return entry;
      }
    }
    return undefined;
  }

  /** Returns the shape entry whose close button contains the given world point, or undefined. */
  hitTestCloseButton(worldX: number, worldY: number): CollisionShapeEntry | undefined {
    for (const [, entry] of this.shapes) {
      const anchor = this.getTopRightVertex(entry.data.vertices);
      const radius = 10;
      if (Math.hypot(worldX - anchor[0], worldY - anchor[1]) <= radius * 1.5) {
        return entry;
      }
    }
    return undefined;
  }

  setCloseButtonsVisible(visible: boolean): void {
    this._closeButtonsVisible = visible;
    for (const [, entry] of this.shapes) {
      entry.closeBtn.visible = visible;
    }
  }

  getShapes(): Map<string, CollisionShapeEntry> {
    return this.shapes;
  }

  private getBoundingBox(vertices: [number, number][]): { minX: number; minY: number; maxX: number; maxY: number } {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of vertices) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    return { minX, minY, maxX, maxY };
  }

  /** Find the vertex closest to the top-right corner of the bounding box. */
  private getTopRightVertex(vertices: [number, number][]): [number, number] {
    const bb = this.getBoundingBox(vertices);
    let best = vertices[0];
    let bestDist = Infinity;
    for (const v of vertices) {
      const dist = Math.hypot(v[0] - bb.maxX, v[1] - bb.minY);
      if (dist < bestDist) {
        bestDist = dist;
        best = v;
      }
    }
    return best;
  }

  private drawCloseButton(g: Graphics, vertices: [number, number][]): void {
    if (vertices.length < 3) return;
    const anchor = this.getTopRightVertex(vertices);
    const cx = anchor[0];
    const cy = anchor[1];
    const r = 10;

    // Circle background
    g.circle(cx, cy, r).fill({ color: 0xdc2626, alpha: 0.85 });
    // X lines
    const s = 4;
    g.moveTo(cx - s, cy - s).lineTo(cx + s, cy + s).stroke({ color: 0xffffff, width: 2 });
    g.moveTo(cx + s, cy - s).lineTo(cx - s, cy + s).stroke({ color: 0xffffff, width: 2 });
  }

  private drawPolygon(graphics: Graphics, vertices: [number, number][], color: number): void {
    if (vertices.length < 3) return;
    const flatPoints = vertices.flat();
    graphics.poly(flatPoints).fill({ color, alpha: 0.25 }).stroke({ color, width: 2, alpha: 0.7 });
    for (const [vx, vy] of vertices) {
      graphics.circle(vx, vy, 4).fill({ color: 0xffffff, alpha: 0.8 });
    }
  }

  /** Ray-casting point-in-polygon test. */
  private pointInPolygon(px: number, py: number, vertices: [number, number][]): boolean {
    let inside = false;
    for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
      const xi = vertices[i][0], yi = vertices[i][1];
      const xj = vertices[j][0], yj = vertices[j][1];
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }
}
