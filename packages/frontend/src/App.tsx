import { useRef } from 'react';
import './App.css';

export function App() {
  const canvasRef = useRef<HTMLDivElement>(null);

  return (
    <div className="editor-layout">
      <header className="top-toolbar">
        <span className="brand">Embers of Life</span>
        <span className="separator">|</span>
        <span>Level Editor</span>
      </header>

      <div className="editor-body">
        <aside className="left-toolbar">
          <div className="tool-placeholder">Tools</div>
        </aside>

        <div className="canvas-container" ref={canvasRef}>
          <p style={{ padding: 20, color: '#64748b' }}>PixiJS canvas will render here</p>
        </div>

        <aside className="side-panel">
          <div className="panel-placeholder">Side Panel</div>
        </aside>
      </div>
    </div>
  );
}
