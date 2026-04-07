import type { EditorApp } from '../EditorApp.js';

export interface ToolEvent {
  screenX: number;
  screenY: number;
  worldX: number;
  worldY: number;
  button: number;
  originalEvent: PointerEvent;
}

export abstract class BaseTool {
  constructor(protected editor: EditorApp) {}
  onPointerDown?(e: ToolEvent): void;
  onPointerMove?(e: ToolEvent): void;
  onPointerUp?(e: ToolEvent): void;
  onActivate?(): void;
  onDeactivate?(): void;
}
