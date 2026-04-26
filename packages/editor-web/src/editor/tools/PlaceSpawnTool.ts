import { BaseTool, type ToolEvent } from './BaseTool.js';
import { api } from '../../api/client.js';
import { useLevelStore } from '../../stores/level.store.js';

export class PlaceSpawnTool extends BaseTool {
  async onPointerDown(e: ToolEvent) {
    const level = useLevelStore.getState().currentLevel;
    if (!level) return;
    const updated = await api.updateLevel(level.id, {
      spawnX: e.worldX,
      spawnY: e.worldY,
    });
    useLevelStore.setState({ currentLevel: updated });
    this.editor.renderSpawnMarker?.(updated.spawnX, updated.spawnY);
  }
  onActivate(): void { this.editor.app.canvas.style.cursor = 'crosshair'; }
  onDeactivate(): void { this.editor.app.canvas.style.cursor = 'default'; }
}
