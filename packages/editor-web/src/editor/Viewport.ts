import { Container } from 'pixi.js';

export class Viewport {
  readonly container: Container;
  private _zoom = 1;
  private _x = 0;
  private _y = 0;

  constructor() {
    this.container = new Container();
    this.container.sortableChildren = true;
  }

  get zoom(): number { return this._zoom; }
  get x(): number { return this._x; }
  get y(): number { return this._y; }

  setPosition(x: number, y: number): void {
    this._x = x;
    this._y = y;
    this.container.position.set(-x * this._zoom, -y * this._zoom);
  }

  setZoom(zoom: number, pivotScreenX: number, pivotScreenY: number): void {
    const worldX = this._x + pivotScreenX / this._zoom;
    const worldY = this._y + pivotScreenY / this._zoom;
    this._zoom = Math.max(0.1, Math.min(5, zoom));
    this._x = worldX - pivotScreenX / this._zoom;
    this._y = worldY - pivotScreenY / this._zoom;
    this.container.scale.set(this._zoom);
    this.container.position.set(-this._x * this._zoom, -this._y * this._zoom);
  }

  pan(deltaScreenX: number, deltaScreenY: number): void {
    this._x -= deltaScreenX / this._zoom;
    this._y -= deltaScreenY / this._zoom;
    this.container.position.set(-this._x * this._zoom, -this._y * this._zoom);
  }

  screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
    return {
      x: this._x + screenX / this._zoom,
      y: this._y + screenY / this._zoom,
    };
  }

  getVisibleBounds(screenWidth: number, screenHeight: number) {
    return {
      x1: this._x, y1: this._y,
      x2: this._x + screenWidth / this._zoom,
      y2: this._y + screenHeight / this._zoom,
    };
  }
}
