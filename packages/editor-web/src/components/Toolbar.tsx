import { useEditorStore } from '../stores/editor.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { useSettingsStore } from '../stores/settings.store.js';
import { useUiStore } from '../stores/ui.store.js';
import { api } from '../api/client.js';

const PLAYER_URL = (import.meta.env.VITE_PLAYER_URL as string | undefined) ?? 'http://localhost:5174';

export function Toolbar() {
  const zoom = useEditorStore((s) => s.zoom);
  const cursorWorldX = useEditorStore((s) => s.cursorWorldX);
  const cursorWorldY = useEditorStore((s) => s.cursorWorldY);
  const currentLevel = useLevelStore((s) => s.currentLevel);
  const openSettings = useSettingsStore((s) => s.openModal);
  const settingsLoaded = useSettingsStore((s) => s.loaded);
  const ready = useSettingsStore((s) => s.isReadyToGenerate());
  // Only warn once settings have actually been fetched — never on the
  // initial empty state, which would flash a false alarm.
  const showSettingsWarning = settingsLoaded && !ready;
  const setShowDemos = useUiStore((s) => s.setShowDemos);
  const setShowImportUrl = useUiStore((s) => s.setShowImportUrl);
  const showToast = useUiStore((s) => s.showToast);

  const slug = currentLevel
    ? (currentLevel.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level')
    : 'level';

  return (
    <header className="top-toolbar" aria-label="Editor actions">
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
            onClick={() => showToast(`Exported ${slug}.glim`)}
            title="Download this level as a .glim bundle">Export</a>
        </>
      )}
      <button className="toolbar-action" onClick={() => setShowImportUrl(true)} title="Import a .glim from URL">Import URL</button>
      <button className="toolbar-action" onClick={() => setShowDemos(true)} title="Browse curated demo levels">Demos</button>
      <span className="toolbar-info toolbar-info--zoom">Zoom: {Math.round(zoom * 100)}%</span>
      <span className="toolbar-info toolbar-info--coords">x: {cursorWorldX}, y: {cursorWorldY}</span>
      <button
        className="toolbar-action"
        onClick={openSettings}
        title={showSettingsWarning
          ? 'AI provider key missing — custom levels need one. Demos work without keys.'
          : 'Open settings'}
      >
        {showSettingsWarning && (
          <svg
            className="settings-warning-icon"
            viewBox="0 0 16 16"
            width="14"
            height="14"
            aria-label="Configuration needed"
            role="img"
          >
            <path
              d="M8 1.5 L15 14 L1 14 Z"
              fill="currentColor"
              stroke="none"
            />
            <rect x="7.3" y="6" width="1.4" height="4" rx="0.7" fill="var(--slate-surface)" />
            <circle cx="8" cy="12" r="0.9" fill="var(--slate-surface)" />
          </svg>
        )}
        Settings
      </button>
    </header>
  );
}
