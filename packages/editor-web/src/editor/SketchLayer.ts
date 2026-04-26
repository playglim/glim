import { Graphics, RenderTexture } from 'pixi.js';
import type { Application } from 'pixi.js';

/**
 * Helper utilities for sketch rasterization within an active region.
 * No longer a persistent layer — sketch Graphics lives inside the region container.
 */
export async function rasterizeSketchGraphics(
  app: Application,
  graphics: Graphics,
  regionX: number,
  regionY: number,
  width: number,
  height: number,
): Promise<string | undefined> {
  if (graphics.bounds.width === 0) return undefined;
  const renderTexture = RenderTexture.create({ width, height });
  const origX = graphics.x;
  const origY = graphics.y;
  // The graphics coordinates are already local to the region container,
  // so no offset adjustment needed.
  graphics.x = 0;
  graphics.y = 0;
  app.renderer.render({ container: graphics, target: renderTexture });
  graphics.x = origX;
  graphics.y = origY;
  const canvas = app.renderer.extract.canvas(renderTexture) as HTMLCanvasElement;
  renderTexture.destroy();
  return canvas.toDataURL('image/png').split(',')[1];
}
