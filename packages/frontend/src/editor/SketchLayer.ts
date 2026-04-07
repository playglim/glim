import { Container, Graphics, RenderTexture } from 'pixi.js';
import type { Application } from 'pixi.js';

export class SketchLayer {
  readonly container: Container;
  private graphics: Graphics;

  constructor(parentContainer: Container) {
    this.container = parentContainer;
    this.graphics = new Graphics();
    this.container.addChild(this.graphics);
  }

  drawStroke(points: { x: number; y: number }[], color: string, width: number = 8): void {
    if (points.length < 2) return;
    const hexColor = parseInt(color.replace('#', ''), 16);
    this.graphics.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      this.graphics.lineTo(points[i].x, points[i].y);
    }
    this.graphics.stroke({ color: hexColor, width, alpha: 0.6, cap: 'round', join: 'round' });
  }

  clearArea(x: number, y: number, width: number, height: number): void {
    this.graphics.clear();
  }

  clearAll(): void { this.graphics.clear(); }

  async rasterize(app: Application, x: number, y: number, width: number, height: number): Promise<string | undefined> {
    if (this.graphics.bounds.width === 0) return undefined;
    const renderTexture = RenderTexture.create({ width, height });
    const origX = this.graphics.x;
    const origY = this.graphics.y;
    this.graphics.x = -x;
    this.graphics.y = -y;
    app.renderer.render({ container: this.graphics, target: renderTexture });
    this.graphics.x = origX;
    this.graphics.y = origY;
    const canvas = app.renderer.extract.canvas(renderTexture) as HTMLCanvasElement;
    renderTexture.destroy();
    return canvas.toDataURL('image/png').split(',')[1];
  }
}
