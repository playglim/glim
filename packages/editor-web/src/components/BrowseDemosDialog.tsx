import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useLevelStore } from '../stores/level.store.js';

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
      onClose();
    } catch (e) {
      setError(`Import failed: ${(e as Error).message}`);
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}
        style={{ background: '#1a1a2e', color: 'white', padding: '24px 32px',
          borderRadius: 12, minWidth: 360, maxWidth: 560, maxHeight: '80vh', overflow: 'auto' }}>
        <h2 style={{ marginTop: 0 }}>Browse demo levels</h2>
        {error && <p style={{ color: '#ef4444' }}>{error}</p>}
        {!demos && !error && <p>Loading...</p>}
        {demos && demos.length === 0 && <p>No demos available.</p>}
        {demos && demos.map((d) => (
          <div key={d.id} style={{ borderTop: '1px solid #333', padding: '12px 0' }}>
            <h3 style={{ margin: '0 0 4px' }}>{d.name}</h3>
            <p style={{ margin: '0 0 4px', opacity: 0.7, fontSize: 12 }}>by {d.author}</p>
            <p style={{ margin: '0 0 8px' }}>{d.description}</p>
            <button
              className="toolbar-action"
              disabled={importingId !== null}
              onClick={() => onImport(d)}>
              {importingId === d.id ? 'Importing...' : 'Import'}
            </button>
          </div>
        ))}
        <div style={{ marginTop: 16, textAlign: 'right' }}>
          <button className="toolbar-action" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
