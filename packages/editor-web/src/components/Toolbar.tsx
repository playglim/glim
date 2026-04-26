import { useEditorStore } from '../stores/editor.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { useSettingsStore } from '../stores/settings.store.js';

export function Toolbar() {
  const zoom = useEditorStore((s) => s.zoom);
  const cursorWorldX = useEditorStore((s) => s.cursorWorldX);
  const cursorWorldY = useEditorStore((s) => s.cursorWorldY);
  const currentLevel = useLevelStore((s) => s.currentLevel);
  const openSettings = useSettingsStore((s) => s.openModal);

  return (
    <header className="top-toolbar">
      <span className="brand">Embers of Life</span>
      <span className="separator">|</span>
      <span>{currentLevel?.name ?? 'No level selected'}</span>
      <span style={{ flex: 1 }} />
      <span className="toolbar-info">Zoom: {Math.round(zoom * 100)}%</span>
      <span className="toolbar-info">x: {cursorWorldX}, y: {cursorWorldY}</span>
      <button className="settings-btn" onClick={openSettings} title="Settings">&#9881;&#65039;</button>
    </header>
  );
}
