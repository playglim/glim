import { create } from 'zustand';

export type ToolType = 'pan' | 'select-area' | 'sketch-brush' | 'collision-polygon' | 'place-spawn';
export type CollisionShapeType = 'polygon' | 'rectangle' | 'circle';

export interface LayerChannelVisibility { group: boolean; tiles: boolean; collision: boolean }

export const layerVis = (
  map: Record<string, LayerChannelVisibility>,
  layerId: string,
): LayerChannelVisibility => map[layerId] ?? { group: true, tiles: true, collision: true };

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
  layerVisibility: Record<string, LayerChannelVisibility>;
  brushSize: number;
  activeLayerId: string | null;

  setTool: (tool: ToolType) => void;
  setZoom: (zoom: number) => void;
  setCamera: (x: number, y: number) => void;
  setCursorWorld: (x: number, y: number) => void;
  setSelectedArea: (area: EditorState['selectedArea']) => void;
  setActiveSketchColor: (color: string) => void;
  setActiveCollisionType: (type: 'WALL' | 'HAZARD' | 'WATER' | 'EXIT') => void;
  setCollisionShapeType: (type: CollisionShapeType) => void;
  setActiveLayerId: (id: string | null) => void;
  toggleLayerGroupVisible: (layerId: string) => void;
  toggleLayerChannelVisible: (layerId: string, channel: 'tiles' | 'collision') => void;
  setBrushSize: (size: number) => void;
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
  layerVisibility: {},
  brushSize: 8,
  activeLayerId: null,

  setTool: (tool) => set({ activeTool: tool }),
  setZoom: (zoom) => set({ zoom: Math.max(0.1, Math.min(5, zoom)) }),
  setCamera: (cameraX, cameraY) => set({ cameraX, cameraY }),
  setCursorWorld: (cursorWorldX, cursorWorldY) => set({ cursorWorldX, cursorWorldY }),
  setSelectedArea: (selectedArea) => set({ selectedArea }),
  setActiveSketchColor: (activeSketchColor) => set({ activeSketchColor }),
  setActiveCollisionType: (activeCollisionType) => set({ activeCollisionType }),
  setCollisionShapeType: (collisionShapeType) => set({ collisionShapeType }),
  setActiveLayerId: (activeLayerId) => set({ activeLayerId }),
  toggleLayerGroupVisible: (layerId) =>
    set((state) => {
      const vis = layerVis(state.layerVisibility, layerId);
      return { layerVisibility: { ...state.layerVisibility, [layerId]: { ...vis, group: !vis.group } } };
    }),
  toggleLayerChannelVisible: (layerId, channel) =>
    set((state) => {
      const vis = layerVis(state.layerVisibility, layerId);
      return { layerVisibility: { ...state.layerVisibility, [layerId]: { ...vis, [channel]: !vis[channel] } } };
    }),
  setBrushSize: (brushSize) => set({ brushSize }),
  refreshTiles: () => {},
  setRefreshTiles: (fn) => set({ refreshTiles: fn }),
  exportSketch: async () => undefined,
  setExportSketch: (fn) => set({ exportSketch: fn }),
  clearSketch: () => {},
  setClearSketch: (fn) => set({ clearSketch: fn }),
  leftToolbarExpanded: true,
  toggleLeftToolbar: () => set((s) => ({ leftToolbarExpanded: !s.leftToolbarExpanded })),
}));
