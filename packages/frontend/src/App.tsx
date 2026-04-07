import { useEffect, useRef } from 'react';
import { EditorApp } from './editor/EditorApp.js';
import { useEditorStore } from './stores/editor.store.js';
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

    editor.init(canvasRef.current).then(() => {
      editor.onViewportChange = () => {
        setZoom(editor.viewport.zoom);
        setCamera(editor.viewport.x, editor.viewport.y);
      };
      editor.onCursorMove = (x, y) => {
        setCursorWorld(Math.round(x), Math.round(y));
      };
    });

    return () => {
      editor.destroy();
      editorRef.current = null;
    };
  }, []);

  const zoom = useEditorStore((s) => s.zoom);
  const cursorWorldX = useEditorStore((s) => s.cursorWorldX);
  const cursorWorldY = useEditorStore((s) => s.cursorWorldY);

  return (
    <div className="editor-layout">
      <header className="top-toolbar">
        <span className="brand">Embers of Life</span>
        <span className="separator">|</span>
        <span>Level Editor</span>
        <span style={{ flex: 1 }} />
        <span className="toolbar-info">Zoom: {Math.round(zoom * 100)}%</span>
        <span className="toolbar-info">x: {cursorWorldX}, y: {cursorWorldY}</span>
      </header>

      <div className="editor-body">
        <aside className="left-toolbar">
          <div className="tool-placeholder">Tools</div>
        </aside>

        <div className="canvas-container" ref={canvasRef} />

        <aside className="side-panel">
          <div className="panel-placeholder">Side Panel</div>
        </aside>
      </div>
    </div>
  );
}
