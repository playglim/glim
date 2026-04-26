import { create } from 'zustand';
import type { TileLayer } from '@playglim/shared';

export type ToolType = 'pan' | 'select-area' | 'sketch-brush' | 'collision-polygon' | 'place-spawn';
export type CollisionShapeType = 'polygon' | 'rectangle' | 'circle';

interface EditorState {
  activeTool: ToolType;
  zoom: number;
  cameraX: number;
  cameraY: number;
  cursorWorldX: number;
  cursorWorldY: number;
  selectedArea: { x: number; y: number; width: number; height: number } | null;
  activeSketchColor: string;
  activeCollisionType: 'WALL' | 'HAZARD' | 'WATER' | 'EXIT';
  collisionShapeType: CollisionShapeType;
  layerVisibility: Record<string, boolean>;
  brushSize: number;
  activeTileLayer: TileLayer;

  setTool: (tool: ToolType) => void;
  setZoom: (zoom: number) => void;
  setCamera: (x: number, y: number) => void;
  setCursorWorld: (x: number, y: number) => void;
  setSelectedArea: (area: EditorState['selectedArea']) => void;
  setActiveSketchColor: (color: string) => void;
  setActiveCollisionType: (type: 'WALL' | 'HAZARD' | 'WATER' | 'EXIT') => void;
  setCollisionShapeType: (type: CollisionShapeType) => void;
  toggleLayerVisibility: (layer: string) => void;
  setBrushSize: (size: number) => void;
  setActiveTileLayer: (layer: TileLayer) => void;
  refreshTiles: () => void;
  setRefreshTiles: (fn: () => void) => void;
  exportSketch: () => Promise<string | undefined>;
  setExportSketch: (fn: () => Promise<string | undefined>) => void;
  clearSketch: () => void;
  setClearSketch: (fn: () => void) => void;
  leftToolbarExpanded: boolean;
  toggleLeftToolbar: () => void;
}

export const useEditorStore = create<EditorState>()((set) => ({
  activeTool: 'pan',
  zoom: 1,
  cameraX: 0, cameraY: 0,
  cursorWorldX: 0, cursorWorldY: 0,
  selectedArea: null,
  activeSketchColor: '#22c55e',
  activeCollisionType: 'WALL',
  collisionShapeType: 'polygon',
  layerVisibility: { tiles: true, collision: true },
  brushSize: 8,
  activeTileLayer: 'GAME' as TileLayer,

  setTool: (tool) => set({ activeTool: tool }),
  setZoom: (zoom) => set({ zoom: Math.max(0.1, Math.min(5, zoom)) }),
  setCamera: (cameraX, cameraY) => set({ cameraX, cameraY }),
  setCursorWorld: (cursorWorldX, cursorWorldY) => set({ cursorWorldX, cursorWorldY }),
  setSelectedArea: (selectedArea) => set({ selectedArea }),
  setActiveSketchColor: (activeSketchColor) => set({ activeSketchColor }),
  setActiveCollisionType: (activeCollisionType) => set({ activeCollisionType }),
  setCollisionShapeType: (collisionShapeType) => set({ collisionShapeType }),
  toggleLayerVisibility: (layer) =>
    set((state) => ({
      layerVisibility: { ...state.layerVisibility, [layer]: !state.layerVisibility[layer] },
    })),
  setBrushSize: (brushSize) => set({ brushSize }),
  setActiveTileLayer: (activeTileLayer) => set({ activeTileLayer }),
  refreshTiles: () => {},
  setRefreshTiles: (fn) => set({ refreshTiles: fn }),
  exportSketch: async () => undefined,
  setExportSketch: (fn) => set({ exportSketch: fn }),
  clearSketch: () => {},
  setClearSketch: (fn) => set({ clearSketch: fn }),
  leftToolbarExpanded: true,
  toggleLeftToolbar: () => set((s) => ({ leftToolbarExpanded: !s.leftToolbarExpanded })),
}));
