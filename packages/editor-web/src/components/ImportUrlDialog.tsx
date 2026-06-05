import { useState } from 'react';
import { api } from '../api/client.js';
import { useLevelStore } from '../stores/level.store.js';
import { useUiStore } from '../stores/ui.store.js';

interface ImportUrlDialogProps {
  onClose: () => void;
}

export function ImportUrlDialog({ onClose }: ImportUrlDialogProps) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadLevels = useLevelStore((s) => s.loadLevels);
  const selectLevel = useLevelStore((s) => s.selectLevel);
  const showToast = useUiStore((s) => s.showToast);

  const submit = async () => {
    if (!url.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.importLevelFromUrl(url.trim());
      await loadLevels();
      const fresh = useLevelStore.getState().levels.find((l) => l.id === result.levelId);
      if (fresh) selectLevel(fresh);
      showToast(fresh ? `Imported: ${fresh.name}` : 'Level imported');
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={busy ? undefined : onClose}>
      <div className="modal modal--narrow" role="dialog" aria-modal="true" aria-labelledby="import-modal-title"
        onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2 id="import-modal-title">Import a .glim URL</h2>
          <button className="modal-close" onClick={onClose} disabled={busy} aria-label="Close">×</button>
        </header>
        <p className="modal-status">Paste the URL of a published .glim bundle. Imported levels open immediately.</p>
        <input
          className="modal-input"
          autoFocus
          placeholder="https://example.com/level.glim"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void submit(); }}
          disabled={busy}
        />
        {error && <p className="modal-error" role="alert">{error}</p>}
        <footer className="modal-footer">
          <button className="toolbar-action" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="toolbar-action toolbar-action--primary"
            onClick={() => void submit()}
            disabled={!url.trim() || busy}>
            {busy ? 'Importing...' : 'Import'}
          </button>
        </footer>
      </div>
    </div>
  );
}
