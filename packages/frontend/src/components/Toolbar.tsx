import { useEditorStore } from '../stores/editor.store.js';
import { useProjectStore } from '../stores/project.store.js';

export function Toolbar() {
  const zoom = useEditorStore((s) => s.zoom);
  const cursorWorldX = useEditorStore((s) => s.cursorWorldX);
  const cursorWorldY = useEditorStore((s) => s.cursorWorldY);
  const currentProject = useProjectStore((s) => s.currentProject);
  const currentLevel = useProjectStore((s) => s.currentLevel);

  return (
    <header className="top-toolbar">
      <span className="brand">Embers of Life</span>
      <span className="separator">|</span>
      <span>{currentProject?.name ?? 'No project'}</span>
      <span className="separator">|</span>
      <span>{currentLevel?.name ?? 'No level'}</span>
      <span style={{ flex: 1 }} />
      <span className="toolbar-info">Zoom: {Math.round(zoom * 100)}%</span>
      <span className="toolbar-info">x: {cursorWorldX}, y: {cursorWorldY}</span>
    </header>
  );
}
