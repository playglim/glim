import { useState } from 'react';
import { useSettingsStore, type ProviderMetadata } from '../stores/settings.store.js';
import { ArrowLeftIcon, ChevronRightIcon } from './icons.js';

interface Props {
  detailProviderId: string | null;
  onOpenProvider: (providerId: string) => void;
  onBack: () => void;
}

export function ProvidersPane({ detailProviderId, onOpenProvider, onBack }: Props) {
  const { providers, credentials } = useSettingsStore();
  const detail = providers.find((p) => p.id === detailProviderId);

  if (detail) {
    return (
      <ProviderDetail
        key={detail.id}
        provider={detail}
        connected={credentials[detail.id] ?? false}
        onBack={onBack}
      />
    );
  }

  return (
    <>
      <h3>AI providers</h3>
      <ul className="provider-list">
        {providers.map((p) => {
          const connected = credentials[p.id] ?? false;
          return (
            <li key={p.id}>
              <button className="provider-row" onClick={() => onOpenProvider(p.id)}>
                <span className="provider-name">{p.label}</span>
                <span className={connected ? 'provider-status provider-status--connected' : 'provider-status'}>
                  {connected ? 'Connected' : 'Not connected'}
                </span>
                <ChevronRightIcon />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

interface DetailProps {
  provider: ProviderMetadata;
  connected: boolean;
  onBack: () => void;
}

function ProviderDetail({ provider, connected, onBack }: DetailProps) {
  const { saveCredential, removeCredential } = useSettingsStore();
  const [editing, setEditing] = useState(!connected);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const connect = async () => {
    if (!value.trim()) return;
    setBusy(true);
    try {
      await saveCredential(provider.id, value.trim());
      setValue('');
      setEditing(false);
    } catch {
      // error is surfaced through the settings store banner
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await removeCredential(provider.id);
      setEditing(true);
    } catch {
      // error is surfaced through the settings store banner
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="pane-back">
        <button className="pane-back-btn" onClick={onBack} aria-label="Back to AI providers">
          <ArrowLeftIcon />
        </button>
        <h3>{provider.label}</h3>
      </div>
      <p className={connected ? 'provider-status provider-status--connected' : 'provider-status'}>
        {connected ? 'Connected' : 'Not connected'}
      </p>
      {editing ? (
        <div className="credential-edit">
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Paste API key"
            aria-label={`API key for ${provider.label}`}
            disabled={busy}
          />
          <button onClick={connect} disabled={busy || !value.trim()}>Connect</button>
          {connected && <button onClick={() => setEditing(false)} disabled={busy}>Cancel</button>}
        </div>
      ) : (
        <div className="credential-view">
          <span className="credential-masked">●●●●●●●● API key saved</span>
          <button onClick={() => setEditing(true)} disabled={busy}>Replace key</button>
          <button onClick={disconnect} disabled={busy}>Disconnect</button>
        </div>
      )}
    </>
  );
}
