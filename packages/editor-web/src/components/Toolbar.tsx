import { useState } from 'react';
import { useEditorStore } from '../stores/editor.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { useSettingsStore } from '../stores/settings.store.js';
import { api } from '../api/client.js';
import { BrowseDemosDialog } from './BrowseDemosDialog.js';

const PLAYER_URL = (import.meta.env.VITE_PLAYER_URL as string | undefined) ?? 'http://localhost:5174';

export function Toolbar() {
  const zoom = useEditorStore((s) => s.zoom);
  const cursorWorldX = useEditorStore((s) => s.cursorWorldX);
  const cursorWorldY = useEditorStore((s) => s.cursorWorldY);
  const currentLevel = useLevelStore((s) => s.currentLevel);
  const openSettings = useSettingsStore((s) => s.openModal);
  const loadLevels = useLevelStore((s) => s.loadLevels);
  const [showDemos, setShowDemos] = useState(false);

  const onImport = async () => {
    const url = window.prompt('Paste a .glim URL to import:');
    if (!url) return;
    try {
      const result = await api.importLevelFromUrl(url);
      await loadLevels();
      window.alert(`Imported. New level id: ${result.levelId}`);
    } catch (e) {
      window.alert(`Import failed: ${(e as Error).message}`);
    }
  };

  const slug = currentLevel
    ? (currentLevel.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level')
    : 'level';

  return (
    <header className="top-toolbar">
      <span className="brand">Glim</span>
      <span className="separator">|</span>
      <span>{currentLevel?.name ?? 'No level selected'}</span>
      <span style={{ flex: 1 }} />
      {currentLevel && (
        <>
          <button className="toolbar-action"
            onClick={() => window.open(`${PLAYER_URL}/?levelId=${currentLevel.id}`, '_blank')}
            title="Play this level">Play</button>
          <a className="toolbar-action"
            href={api.exportLevelUrl(currentLevel.id)}
            download={`${slug}.glim`}
            title="Download this level as a .glim bundle">Export</a>
        </>
      )}
      <button className="toolbar-action" onClick={onImport} title="Import a .glim from URL">Import URL</button>
      <button className="toolbar-action" onClick={() => setShowDemos(true)} title="Browse curated demo levels">Demos</button>
      <span className="toolbar-info">Zoom: {Math.round(zoom * 100)}%</span>
      <span className="toolbar-info">x: {cursorWorldX}, y: {cursorWorldY}</span>
      <button className="settings-btn" onClick={openSettings} title="Settings">&#9881;&#65039;</button>
      {showDemos && <BrowseDemosDialog onClose={() => setShowDemos(false)} />}
    </header>
  );
}
