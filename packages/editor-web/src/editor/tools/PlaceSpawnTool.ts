import { BaseTool, type ToolEvent } from './BaseTool.js';
import { api } from '../../api/client.js';
import { useLevelStore } from '../../stores/level.store.js';
import { useEditorStore } from '../../stores/editor.store.js';

export class PlaceSpawnTool extends BaseTool {
  async onPointerDown(e: ToolEvent) {
    const level = useLevelStore.getState().currentLevel;
    if (!level) return;
    const activeLayerId = useEditorStore.getState().activeLayerId;
    const updated = await api.updateLevel(level.id, {
      spawnX: e.worldX,
      spawnY: e.worldY,
      ...(activeLayerId ? { spawnLayerId: activeLayerId } : {}),
    });
    // Refetch the full level: the server resets the spawn layer's parallax
    // to 1, and the PATCH response carries no layers.
    await useLevelStore.getState().refreshCurrentLevel();
    this.editor.renderSpawnMarker?.(updated.spawnX, updated.spawnY);
  }
  onActivate(): void { this.editor.app.canvas.style.cursor = 'crosshair'; }
  onDeactivate(): void { this.editor.app.canvas.style.cursor = 'default'; }
}
