import { useEffect } from 'react';
import { useSettingsStore } from '../stores/settings.store.js';
import { ProviderCredentialField } from './ProviderCredentialField.js';
import { ProviderActiveSelect } from './ProviderActiveSelect.js';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: Props) {
  const {
    providers, credentials, active, loaded, error,
    fetchAll, saveCredential, removeCredential, setActive, clearError,
  } = useSettingsStore();

  useEffect(() => {
    if (open && !loaded) void fetchAll();
  }, [open, loaded, fetchAll]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title"
        onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2 id="settings-modal-title">Settings</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close settings">×</button>
        </header>

        {error && (
          <p className="modal-error" onClick={clearError} role="alert">{error}</p>
        )}

        <section>
          <h3>API Credentials</h3>
          {providers.map((p) => (
            <ProviderCredentialField
              key={p.id}
              providerLabel={p.label}
              configured={credentials[p.id] ?? false}
              onSave={(apiKey) => saveCredential(p.id, apiKey)}
              onRemove={() => removeCredential(p.id)}
            />
          ))}
        </section>

        <section>
          <h3>Active Providers</h3>
          <div className="active-slot">
            <h4>Text (prompt processing)</h4>
            <ProviderActiveSelect
              kind="text"
              providers={providers}
              credentials={credentials}
              value={active.text}
              onChange={(providerId, model) => setActive('text', providerId, model)}
            />
          </div>
          <div className="active-slot">
            <h4>Image generation</h4>
            <ProviderActiveSelect
              kind="image"
              providers={providers}
              credentials={credentials}
              value={active.image}
              onChange={(providerId, model) => setActive('image', providerId, model)}
            />
          </div>
        </section>

        <footer className="modal-footer">
          <button onClick={onClose}>Close</button>
        </footer>
      </div>
    </div>
  );
}
