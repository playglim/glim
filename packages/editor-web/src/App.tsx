import { useEffect, useRef, useCallback } from 'react';
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { EditorApp } from './editor/EditorApp.js';
import { useEditorStore, type ToolType } from './stores/editor.store.js';
import { useGenerationStore } from './stores/generation.store.js';
import { useLevelStore } from './stores/level.store.js';
import { useSettingsStore } from './stores/settings.store.js';
import { useUiStore } from './stores/ui.store.js';
import { api } from './api/client.js';
import { Toolbar } from './components/Toolbar.js';
import { LeftToolbar } from './components/LeftToolbar.js';
import { SidePanel } from './components/SidePanel.js';
import { SettingsModal } from './components/SettingsModal.js';
import { BrowseDemosDialog } from './components/BrowseDemosDialog.js';
import { ImportUrlDialog } from './components/ImportUrlDialog.js';
import type { OutputSizeKey, RegionScaleKey } from '@playglim/shared';
import './App.css';

const TOOLS_BY_NUMBER: ToolType[] = ['pan', 'select-area', 'sketch-brush', 'collision-polygon', 'place-spawn'];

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
    let unsubLevel: (() => void) | undefined;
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
        () => useGenerationStore.getState().regionScale as RegionScaleKey,
        () => useEditorStore.getState().activeCollisionType,
        () => useEditorStore.getState().collisionShapeType,
        (area) => useEditorStore.getState().setSelectedArea(area),
        () => useEditorStore.getState().setSelectedArea(null),
        async (type, vertices) => {
          const level = useLevelStore.getState().currentLevel;
          const layerId = useEditorStore.getState().activeLayerId;
          if (!level || !layerId) return;
          const shape = await api.createCollision(level.id, { type, vertices, layerId });
          editor.collisionLayerManager.addShape(shape);
        },
        async (id) => {
          await api.deleteCollision(id);
        },
        async (id, vertices) => {
          await api.updateCollision(id, { vertices });
        },
      );

      editor.setActiveTool(useEditorStore.getState().activeTool);

      const syncLayers = () => {
        const level = useLevelStore.getState().currentLevel;
        if (!level?.layers) return;
        editor.syncLayers(level.layers, useEditorStore.getState().layerVisibility);
      };

      unsubTool = useEditorStore.subscribe((state, prevState) => {
        if (state.activeTool !== prevState.activeTool) editor.setActiveTool(state.activeTool);
        if (state.layerVisibility !== prevState.layerVisibility) syncLayers();
      });

      unsubLevel = useLevelStore.subscribe((state, prevState) => {
        if (state.currentLevel !== prevState.currentLevel) syncLayers();
      });
    });
    return () => {
      unsubTool?.();
      unsubLevel?.();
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
      const { activeLayerId, setActiveLayerId } = useEditorStore.getState();
      const ids = (currentLevel.layers ?? []).map((l: any) => l.id);
      if (!activeLayerId || !ids.includes(activeLayerId)) {
        setActiveLayerId(currentLevel.spawnLayerId ?? ids[0] ?? null);
      }
      // setCurrentLevel destroyed all per-layer containers; re-establish them with
      // the right order/opacity/visibility before tiles and collisions load in.
      editor.syncLayers(currentLevel.layers ?? [], useEditorStore.getState().layerVisibility);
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

  const settingsOpen = useSettingsStore((s) => s.modalOpen);
  const closeSettings = useSettingsStore((s) => s.closeModal);
  const openSettings = useSettingsStore((s) => s.openModal);
  const ready = useSettingsStore((s) => s.isReadyToGenerate());

  const showDemos = useUiStore((s) => s.showDemos);
  const setShowDemos = useUiStore((s) => s.setShowDemos);
  const showImportUrl = useUiStore((s) => s.showImportUrl);
  const setShowImportUrl = useUiStore((s) => s.setShowImportUrl);
  const showNewLevel = useUiStore((s) => s.showNewLevel);
  const setShowNewLevel = useUiStore((s) => s.setShowNewLevel);
  const closeAllOverlays = useUiStore((s) => s.closeAllOverlays);

  const tourRef = useRef<ReturnType<typeof driver> | null>(null);

  useEffect(() => {
    if (!showNewLevel && tourRef.current) {
      tourRef.current.destroy();
      tourRef.current = null;
    }
  }, [showNewLevel]);

  useEffect(() => () => {
    tourRef.current?.destroy();
    tourRef.current = null;
  }, []);

  const startNewLevelFlow = useCallback(() => {
    setShowNewLevel(true);
    requestAnimationFrame(() => {
      const t = driver({
        showProgress: false,
        allowClose: true,
        onDestroyed: () => {
          tourRef.current = null;
          if (!useLevelStore.getState().currentLevel) {
            setShowNewLevel(false);
          }
        },
      });
      tourRef.current = t;
      t.highlight({
        element: '[data-tour="level-name-input"]',
        popover: {
          title: 'Name your level',
          description: 'Type a short name and press Enter, or click Create level.',
          side: 'left',
          align: 'start',
        },
      });
    });
  }, [setShowNewLevel]);

  useEffect(() => {
    void useSettingsStore.getState().fetchAll();
  }, []);

  // Keyboard shortcuts: 1-5 select tools; Esc closes overlays.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const editable = target?.isContentEditable;
      const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || editable;

      if (e.key === 'Escape') {
        closeAllOverlays();
        if (settingsOpen) closeSettings();
        return;
      }

      if (inField) return;
      if (!useLevelStore.getState().currentLevel) return;

      const idx = '12345'.indexOf(e.key);
      if (idx >= 0) {
        const tool = TOOLS_BY_NUMBER[idx];
        if (tool) {
          useEditorStore.getState().setTool(tool);
          e.preventDefault();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, closeSettings, closeAllOverlays]);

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
        <main className="canvas-container" ref={canvasRef} aria-label="Level canvas">
          {!currentLevel && !showNewLevel && (
            <div className="canvas-empty-state" role="region" aria-labelledby="empty-title">
              <div className="canvas-empty-card">
                <span className="canvas-empty-eyebrow">Glim editor</span>
                <h2 className="canvas-empty-title" id="empty-title">Make a level</h2>
                <p className="canvas-empty-copy">
                  Browse a curated demo to play one in seconds, or start a blank canvas
                  and write your first prompts.
                </p>
                <div className="canvas-empty-actions">
                  <button className="canvas-empty-action canvas-empty-action--primary"
                    onClick={() => setShowDemos(true)}>
                    Browse demos
                  </button>
                  <button className="canvas-empty-action canvas-empty-action--ghost"
                    onClick={startNewLevelFlow}>
                    Create new level
                  </button>
                </div>
                {!ready && (
                  <p className="canvas-empty-hint">
                    Custom levels need an AI provider key.{' '}
                    <button type="button" className="canvas-empty-link" onClick={openSettings}>
                      Open Settings
                    </button>
                    {' '}to add one. Demos work without keys.
                  </p>
                )}
              </div>
            </div>
          )}
        </main>
        <SidePanel />
      </div>
      <SettingsModal open={settingsOpen} onClose={closeSettings} />
      {showDemos && <BrowseDemosDialog onClose={() => setShowDemos(false)} />}
      {showImportUrl && <ImportUrlDialog onClose={() => setShowImportUrl(false)} />}
      <Toast />
    </div>
  );
}

function Toast() {
  const toast = useUiStore((s) => s.toast);
  const dismiss = useUiStore((s) => s.dismissToast);
  if (!toast) return null;
  return (
    <div className="toast" role="status" aria-live="polite" onClick={dismiss}>
      {toast.message}
    </div>
  );
}
