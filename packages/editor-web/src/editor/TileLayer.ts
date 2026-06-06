import { Container, Sprite, Assets, Graphics, Texture } from 'pixi.js';
import type { Tile } from '@playglim/shared';
import { api } from '../api/client.js';

interface TileEntry {
  sprite: Sprite;
  data: Tile;
  container: Container;
}

interface PlaceholderEntry {
  graphics: Graphics;
  container: Container;
}

export class TileLayer {
  private loadedTiles = new Map<string, TileEntry>();
  private loadingTiles = new Set<string>();
  private placeholders = new Map<string, PlaceholderEntry>();
  private margin = 500;

  constructor(
    private readonly getLayerContainer: (layerId: string) => Container,
    private readonly isLayerLive: (layerId: string) => boolean,
  ) {}

  async updateVisibleTiles(levelId: string, viewportBounds: { x1: number; y1: number; x2: number; y2: number }): Promise<void> {
    const expanded = {
      x1: viewportBounds.x1 - this.margin, y1: viewportBounds.y1 - this.margin,
      x2: viewportBounds.x2 + this.margin, y2: viewportBounds.y2 + this.margin,
    };
    const tiles: Tile[] = await api.listTiles(levelId, expanded);
    const visibleIds = new Set(tiles.map((t) => t.id));

    for (const [id, entry] of this.loadedTiles) {
      if (!visibleIds.has(id)) {
        entry.container.removeChild(entry.sprite);
        entry.sprite.destroy();
        this.loadedTiles.delete(id);
      }
    }

    for (const tile of tiles) {
      if (this.loadedTiles.has(tile.id) || this.loadingTiles.has(tile.id)) continue;
      if (!this.isLayerLive(tile.layerId)) continue;
      this.loadingTiles.add(tile.id);

      const container = this.getLayerContainer(tile.layerId);
      const placeholder = new Graphics()
        .rect(tile.x, tile.y, tile.width, tile.height)
        .stroke({ color: 0x3a4554, width: 1, alpha: 0.6 });
      placeholder.label = `placeholder-${tile.id}`;
      container.addChild(placeholder);
      this.placeholders.set(tile.id, { graphics: placeholder, container });

      const imageUrl = api.getTileImageUrl(tile.id);
      try {
        const texture = await Assets.load(imageUrl);
        const phEntry = this.placeholders.get(tile.id);
        if (phEntry) {
          if (!phEntry.container.destroyed) phEntry.container.removeChild(phEntry.graphics);
          if (!phEntry.graphics.destroyed) phEntry.graphics.destroy();
          this.placeholders.delete(tile.id);
        }
        // The layer may have been deleted (or the level switched) while the texture
        // loaded; adding the sprite would resurrect a container for a dead layer.
        if (!this.isLayerLive(tile.layerId)) continue;
        const tileContainer = this.getLayerContainer(tile.layerId);
        const sprite = new Sprite(texture);
        sprite.position.set(tile.x, tile.y);
        sprite.width = tile.width;
        sprite.height = tile.height;
        sprite.zIndex = tile.zIndex;
        tileContainer.addChild(sprite);

        this.loadedTiles.set(tile.id, { sprite, data: tile, container: tileContainer });
      } catch { /* keep placeholder */ }
      finally { this.loadingTiles.delete(tile.id); }
    }
  }

  removeTile(id: string): void {
    const entry = this.loadedTiles.get(id);
    if (!entry) return;
    entry.container.removeChild(entry.sprite);
    entry.sprite.destroy();
    this.loadedTiles.delete(id);
  }

  addTileSprite(tile: Tile, texture: Texture): void {
    if (!this.isLayerLive(tile.layerId)) return;
    const container = this.getLayerContainer(tile.layerId);
    const sprite = new Sprite(texture);
    sprite.position.set(tile.x, tile.y);
    sprite.width = tile.width;
    sprite.height = tile.height;
    sprite.zIndex = tile.zIndex;
    container.addChild(sprite);

    this.loadedTiles.set(tile.id, { sprite, data: tile, container });
  }

  /** Drop entries whose container was destroyed (their layer was removed).
   *  Children were already destroyed together with the container. */
  pruneDestroyed(): void {
    for (const [id, entry] of this.placeholders) {
      if (entry.container.destroyed) this.placeholders.delete(id);
    }
    for (const [id, entry] of this.loadedTiles) {
      if (entry.container.destroyed) this.loadedTiles.delete(id);
    }
  }

  clear(): void {
    for (const [, entry] of this.placeholders) {
      entry.container.removeChild(entry.graphics);
      entry.graphics.destroy();
    }
    this.placeholders.clear();

    for (const [, entry] of this.loadedTiles) {
      entry.sprite.destroy();
    }
    this.loadedTiles.clear();
    // Containers themselves are managed by EditorApp; do not removeChildren here.
  }
}
