import { useEffect, useRef, useCallback } from 'react';
import { EditorApp } from './editor/EditorApp.js';
import { useEditorStore } from './stores/editor.store.js';
import { useGenerationStore } from './stores/generation.store.js';
import { useLevelStore } from './stores/level.store.js';
import { api } from './api/client.js';
import { Toolbar } from './components/Toolbar.js';
import { LeftToolbar } from './components/LeftToolbar.js';
import { SidePanel } from './components/SidePanel.js';
import { ConfirmDeleteDialog } from './components/ConfirmDeleteDialog.js';
import type { OutputSizeKey } from '@embers/shared';
import './App.css';

export function App() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<EditorApp | null>(null);
  const setZoom = useEditorStore((s) => s.setZoom);
  const setCamera = useEditorStore((s) => s.setCamera);
  const setCursorWorld = useEditorStore((s) => s.setCursorWorld);
  const currentLevel = useLevelStore((s) => s.currentLevel);

  useEffect(() => {
    if (!canvasRef.current || editorRef.current) return;
    const editor = new EditorApp();
    editorRef.current = editor;
    let unsubTool: (() => void) | undefined;
    editor.init(canvasRef.current).then(() => {
      editor.onViewportChange = () => {
        setZoom(editor.viewport.zoom);
        setCamera(editor.viewport.x, editor.viewport.y);
        editor.refreshTilesDebounced();
      };
      useEditorStore.getState().setRefreshTiles(() => editor.refreshTiles());
      useEditorStore.getState().setExportSketch(() => editor.exportSketchBase64());
      useEditorStore.getState().setClearSketch(() => editor.getSelectAreaTool()?.clearSketch());
      editor.onCursorMove = (x, y) => {
        setCursorWorld(Math.round(x), Math.round(y));
      };

      editor.initLayers(
        () => useEditorStore.getState().activeSketchColor,
        () => useEditorStore.getState().brushSize,
        () => useGenerationStore.getState().outputSize as OutputSizeKey,
        () => useEditorStore.getState().activeCollisionType,
        () => useEditorStore.getState().collisionShapeType,
        (area) => useEditorStore.getState().setSelectedArea(area),
        () => useEditorStore.getState().setSelectedArea(null),
        async (type, vertices) => {
          const level = useLevelStore.getState().currentLevel;
          if (!level) return;
          const shape = await api.createCollision(level.id, { type, vertices });
          editor.collisionLayerManager.addShape(shape);
        },
        async (id) => {
          await api.deleteCollision(id);
        },
        async (id, vertices) => {
          await api.updateCollision(id, { vertices });
        },
        (id) => {
          useEditorStore.getState().setPendingTileDeleteId(id);
        },
      );

      editor.setActiveTool(useEditorStore.getState().activeTool);

      unsubTool = useEditorStore.subscribe((state, prevState) => {
        if (state.activeTool !== prevState.activeTool) {
          editor.setActiveTool(state.activeTool);
        }
        if (state.layerVisibility !== prevState.layerVisibility) {
          editor.tileLayer.visible = state.layerVisibility.tiles;
          editor.collisionLayer.visible = state.layerVisibility.collision;
        }
      });
    });
    return () => {
      unsubTool?.();
      editor.destroy();
      editorRef.current = null;
    };
  }, []);

  // Load tiles & collisions when level changes
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.setCurrentLevel(currentLevel?.id ?? null);
    if (currentLevel) {
      api.listCollisions(currentLevel.id).then((shapes) => {
        editor.collisionLayerManager.loadShapes(shapes);
      });
    }
  }, [currentLevel?.id]);

  // Lock/unlock region during generation
  const isBusy = useGenerationStore((s) => s.phase !== 'idle');
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.getSelectAreaTool()?.setLocked(isBusy);
  }, [isBusy]);

  const pendingTileDeleteId = useEditorStore((s) => s.pendingTileDeleteId);
  const setPendingTileDeleteId = useEditorStore((s) => s.setPendingTileDeleteId);

  const handleConfirmTileDelete = useCallback(async () => {
    const id = useEditorStore.getState().pendingTileDeleteId;
    if (!id) return;
    const editor = editorRef.current;
    await api.deleteTile(id);
    editor?.tileLayerManager.removeTile(id);
    setPendingTileDeleteId(null);
  }, [setPendingTileDeleteId]);

  const handleClearSketch = useCallback(() => {
    const editor = editorRef.current;
    if (editor) {
      editor.getSelectAreaTool()?.clearSketch();
    }
  }, []);

  return (
    <div className="editor-layout">
      <Toolbar />
      <div className="editor-body">
        <LeftToolbar onClearSketch={handleClearSketch} />
        <div className="canvas-container" ref={canvasRef}>
          {!currentLevel && (
            <div style={{
              position: 'absolute', inset: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'rgba(0,0,0,0.5)', zIndex: 10,
              color: '#ccc', fontSize: '1.25rem', pointerEvents: 'all',
            }}>
              Create or select a level to start
            </div>
          )}
        </div>
        <SidePanel />
      </div>
      {pendingTileDeleteId && (
        <ConfirmDeleteDialog
          onConfirm={handleConfirmTileDelete}
          onCancel={() => setPendingTileDeleteId(null)}
        />
      )}
    </div>
  );
}
