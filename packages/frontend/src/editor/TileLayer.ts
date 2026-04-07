import { Container, Sprite, Assets, Graphics, Texture } from 'pixi.js';
import type { Tile } from '@embers/shared';
import { api } from '../api/client.js';

export class TileLayer {
  readonly container: Container;
  private loadedTiles = new Map<string, Sprite>();
  private loadingTiles = new Set<string>();
  private margin = 500;

  constructor(parentContainer: Container) {
    this.container = parentContainer;
  }

  async updateVisibleTiles(levelId: string, viewportBounds: { x1: number; y1: number; x2: number; y2: number }): Promise<void> {
    const expanded = {
      x1: viewportBounds.x1 - this.margin, y1: viewportBounds.y1 - this.margin,
      x2: viewportBounds.x2 + this.margin, y2: viewportBounds.y2 + this.margin,
    };
    const tiles: Tile[] = await api.listTiles(levelId, expanded);
    const visibleIds = new Set(tiles.map((t) => t.id));

    for (const [id, sprite] of this.loadedTiles) {
      if (!visibleIds.has(id)) {
        this.container.removeChild(sprite);
        sprite.destroy();
        this.loadedTiles.delete(id);
      }
    }

    for (const tile of tiles) {
      if (this.loadedTiles.has(tile.id) || this.loadingTiles.has(tile.id)) continue;
      this.loadingTiles.add(tile.id);

      const placeholder = new Graphics()
        .rect(tile.x, tile.y, tile.width, tile.height)
        .stroke({ color: 0x06b6d4, width: 1, alpha: 0.3 });
      placeholder.label = `placeholder-${tile.id}`;
      this.container.addChild(placeholder);

      const imageUrl = api.getTileImageUrl(tile.id);
      try {
        const texture = await Assets.load(imageUrl);
        const ph = this.container.getChildByLabel(`placeholder-${tile.id}`);
        if (ph) { this.container.removeChild(ph); ph.destroy(); }
        const sprite = new Sprite(texture);
        sprite.position.set(tile.x, tile.y);
        sprite.width = tile.width;
        sprite.height = tile.height;
        sprite.zIndex = tile.zIndex;
        this.container.addChild(sprite);
        this.loadedTiles.set(tile.id, sprite);
      } catch { /* keep placeholder */ }
      finally { this.loadingTiles.delete(tile.id); }
    }
  }

  addTileSprite(tile: Tile, texture: Texture): void {
    const sprite = new Sprite(texture);
    sprite.position.set(tile.x, tile.y);
    sprite.width = tile.width;
    sprite.height = tile.height;
    sprite.zIndex = tile.zIndex;
    this.container.addChild(sprite);
    this.loadedTiles.set(tile.id, sprite);
  }

  clear(): void {
    for (const [, sprite] of this.loadedTiles) sprite.destroy();
    this.loadedTiles.clear();
    this.container.removeChildren();
  }
}
