import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useLevelStore } from '../stores/level.store.js';
import { useUiStore } from '../stores/ui.store.js';

const DEFAULT_INDEX_URL =
  (import.meta.env.VITE_DEMO_LEVELS_INDEX_URL as string | undefined)
  ?? 'https://raw.githubusercontent.com/playglim/demo-levels/main/index.json';

interface DemoEntry {
  id: string; name: string; author: string;
  description: string; url: string;
}

interface BrowseDemosDialogProps {
  onClose: () => void;
}

export function BrowseDemosDialog({ onClose }: BrowseDemosDialogProps) {
  const [demos, setDemos] = useState<DemoEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const loadLevels = useLevelStore((s) => s.loadLevels);
  const showToast = useUiStore((s) => s.showToast);

  useEffect(() => {
    let cancelled = false;
    api.fetchDemoIndex(DEFAULT_INDEX_URL)
      .then((data) => { if (!cancelled) setDemos(data.demos); })
      .catch((e) => { if (!cancelled) setError((e as Error).message); });
    return () => { cancelled = true; };
  }, []);

  const onImport = async (demo: DemoEntry) => {
    setImportingId(demo.id);
    try {
      await api.importLevelFromUrl(demo.url);
      await loadLevels();
      showToast(`Imported demo: ${demo.name}`);
      onClose();
    } catch (e) {
      setError(`Import failed: ${(e as Error).message}`);
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal--narrow" role="dialog" aria-modal="true" aria-labelledby="demos-modal-title"
        onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2 id="demos-modal-title">Browse demo levels</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        </header>
        {error && <p className="modal-error" role="alert">{error}</p>}
        {!demos && !error && <p className="modal-status">Loading...</p>}
        {demos && demos.length === 0 && <p className="modal-status">No demos available.</p>}
        {demos && demos.map((d) => (
          <div key={d.id} className="demo-row">
            <h3 className="demo-name">{d.name}</h3>
            <p className="demo-author">by {d.author}</p>
            <p className="demo-description">{d.description}</p>
            <button
              className="toolbar-action"
              disabled={importingId !== null}
              onClick={() => onImport(d)}>
              {importingId === d.id ? 'Importing...' : 'Import'}
            </button>
          </div>
        ))}
        <footer className="modal-footer">
          <button className="toolbar-action" onClick={onClose}>Close</button>
        </footer>
      </div>
    </div>
  );
}
