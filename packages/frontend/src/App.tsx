import { useEffect, useRef } from 'react';
import { EditorApp } from './editor/EditorApp.js';
import { useEditorStore } from './stores/editor.store.js';
import { useGenerationStore } from './stores/generation.store.js';
import { useProjectStore } from './stores/project.store.js';
import { api } from './api/client.js';
import { Toolbar } from './components/Toolbar.js';
import { LeftToolbar } from './components/LeftToolbar.js';
import { SidePanel } from './components/SidePanel.js';
import './App.css';

export function App() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<EditorApp | null>(null);
  const setZoom = useEditorStore((s) => s.setZoom);
  const setCamera = useEditorStore((s) => s.setCamera);
  const setCursorWorld = useEditorStore((s) => s.setCursorWorld);

  useEffect(() => {
    if (!canvasRef.current || editorRef.current) return;
    const editor = new EditorApp();
    editorRef.current = editor;
    let unsubTool: (() => void) | undefined;
    editor.init(canvasRef.current).then(() => {
      editor.onViewportChange = () => {
        setZoom(editor.viewport.zoom);
        setCamera(editor.viewport.x, editor.viewport.y);
      };
      editor.onCursorMove = (x, y) => {
        setCursorWorld(Math.round(x), Math.round(y));
      };

      editor.initLayers(
        () => useEditorStore.getState().activeSketchColor,
        () => useGenerationStore.getState().aspectRatio,
        () => useEditorStore.getState().activeCollisionType,
        (area) => useEditorStore.getState().setSelectedArea(area),
        async (type, vertices) => {
          const level = useProjectStore.getState().currentLevel;
          if (!level) return;
          const shape = await api.createCollision(level.id, { type, vertices });
          editor.collisionLayerManager.addShape(shape);
        },
      );

      editor.setActiveTool(useEditorStore.getState().activeTool);

      unsubTool = useEditorStore.subscribe((state, prevState) => {
        if (state.activeTool !== prevState.activeTool) {
          editor.setActiveTool(state.activeTool);
        }
      });
    });
    return () => {
      unsubTool?.();
      editor.destroy();
      editorRef.current = null;
    };
  }, []);

  return (
    <div className="editor-layout">
      <Toolbar />
      <div className="editor-body">
        <LeftToolbar />
        <div className="canvas-container" ref={canvasRef} />
        <SidePanel />
      </div>
    </div>
  );
}
