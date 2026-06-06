import { useEffect, useState } from 'react';
import { useSettingsStore } from '../stores/settings.store.js';
import { ProvidersPane } from './ProvidersPane.js';
import { GenerationPane } from './GenerationPane.js';

type Section = 'providers' | 'generation';

const SECTIONS: Array<{ id: Section; label: string }> = [
  { id: 'providers', label: 'AI providers' },
  { id: 'generation', label: 'Generation' },
];

interface Props {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: Props) {
  const { loaded, error, fetchAll, clearError } = useSettingsStore();
  const [section, setSection] = useState<Section>('providers');
  const [providerDetailId, setProviderDetailId] = useState<string | null>(null);

  useEffect(() => {
    if (open && !loaded) void fetchAll();
  }, [open, loaded, fetchAll]);

  useEffect(() => {
    if (!open) {
      setSection('providers');
      setProviderDetailId(null);
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal--settings" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2 id="settings-modal-title">Settings</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close settings">×</button>
        </header>

        <div className="settings-layout">
          <nav className="settings-nav" aria-label="Settings sections">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                className={s.id === section ? 'settings-nav-item settings-nav-item--active' : 'settings-nav-item'}
                onClick={() => {
                  setSection(s.id);
                  setProviderDetailId(null);
                }}
              >
                {s.label}
              </button>
            ))}
          </nav>

          <div className="settings-pane">
            {error && (
              <p className="modal-error" onClick={clearError} role="alert">{error}</p>
            )}
            {section === 'providers' ? (
              <ProvidersPane
                detailProviderId={providerDetailId}
                onOpenProvider={setProviderDetailId}
                onBack={() => setProviderDetailId(null)}
              />
            ) : (
              <GenerationPane />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
