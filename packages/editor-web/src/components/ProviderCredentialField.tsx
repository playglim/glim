import { useState } from 'react';

interface Props {
  providerLabel: string;
  configured: boolean;
  onSave: (apiKey: string) => Promise<void>;
  onRemove: () => Promise<void>;
}

export function ProviderCredentialField({ providerLabel, configured, onSave, onRemove }: Props) {
  const [editing, setEditing] = useState(!configured);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!value.trim()) return;
    setBusy(true);
    try {
      await onSave(value.trim());
      setValue('');
      setEditing(false);
    } catch {
      // error is surfaced through the settings store; keep field state intact
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await onRemove();
      setEditing(true);
    } catch {
      // error is surfaced through the settings store
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="credential-row">
      <label>{providerLabel}</label>
      {editing ? (
        <div className="credential-edit">
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Paste API key"
            disabled={busy}
          />
          <button onClick={save} disabled={busy || !value.trim()}>Save</button>
          {configured && <button onClick={() => setEditing(false)} disabled={busy}>Cancel</button>}
        </div>
      ) : (
        <div className="credential-view">
          <span className="credential-masked">●●●●●●●● configured</span>
          <button onClick={() => setEditing(true)} disabled={busy}>Edit</button>
          <button onClick={remove} disabled={busy}>Remove</button>
        </div>
      )}
    </div>
  );
}
