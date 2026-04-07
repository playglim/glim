import { Container, Graphics } from 'pixi.js';
import type { CollisionShape, CollisionType } from '@embers/shared';
import { COLLISION_DISPLAY } from '@embers/shared';

export class CollisionLayer {
  readonly container: Container;
  private shapes = new Map<string, { graphics: Graphics; data: CollisionShape }>();

  constructor(parentContainer: Container) { this.container = parentContainer; }

  addShape(shape: CollisionShape): void {
    const display = COLLISION_DISPLAY[shape.type];
    const graphics = new Graphics();
    this.drawPolygon(graphics, shape.vertices, display.color);
    this.container.addChild(graphics);
    this.shapes.set(shape.id, { graphics, data: shape });
  }

  updateShape(id: string, vertices: [number, number][]): void {
    const entry = this.shapes.get(id);
    if (!entry) return;
    entry.data.vertices = vertices;
    const display = COLLISION_DISPLAY[entry.data.type];
    entry.graphics.clear();
    this.drawPolygon(entry.graphics, vertices, display.color);
  }

  removeShape(id: string): void {
    const entry = this.shapes.get(id);
    if (!entry) return;
    this.container.removeChild(entry.graphics);
    entry.graphics.destroy();
    this.shapes.delete(id);
  }

  loadShapes(shapes: CollisionShape[]): void {
    this.clear();
    for (const shape of shapes) this.addShape(shape);
  }

  clear(): void {
    for (const [, entry] of this.shapes) entry.graphics.destroy();
    this.shapes.clear();
    this.container.removeChildren();
  }

  private drawPolygon(graphics: Graphics, vertices: [number, number][], color: number): void {
    if (vertices.length < 3) return;
    const flatPoints = vertices.flat();
    graphics.poly(flatPoints).fill({ color, alpha: 0.25 }).stroke({ color, width: 2, alpha: 0.7 });
    for (const [vx, vy] of vertices) {
      graphics.circle(vx, vy, 4).fill({ color: 0xffffff, alpha: 0.8 });
    }
  }
}
