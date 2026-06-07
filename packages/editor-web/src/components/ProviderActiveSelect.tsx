import type { ProviderMetadata } from '../stores/settings.store.js';

interface Props {
  kind: 'text' | 'image';
  providers: ProviderMetadata[];
  credentials: Record<string, boolean>;
  value: { providerId: string; model: string } | null;
  onChange: (providerId: string, model: string) => void;
}

export function ProviderActiveSelect({ kind, providers, credentials, value, onChange }: Props) {
  const eligible = providers.filter((p) => p.kinds.includes(kind));
  const activeProvider = eligible.find((p) => p.id === value?.providerId);
  const eligibleModels = activeProvider?.models.filter((m) => m.kind === kind) ?? [];

  const pickProvider = (providerId: string) => {
    const provider = eligible.find((p) => p.id === providerId);
    if (!provider) return;
    const defaultModel = provider.models.find((m) => m.kind === kind && m.isDefault)
      ?? provider.models.find((m) => m.kind === kind);
    if (!defaultModel) return;
    onChange(providerId, defaultModel.id);
  };

  return (
    <div className="active-select">
      <label>Provider</label>
      <select
        value={value?.providerId ?? ''}
        onChange={(e) => pickProvider(e.target.value)}
      >
        <option value="" disabled>Choose a provider</option>
        {eligible.map((p) => (
          <option
            key={p.id}
            value={p.id}
            disabled={!credentials[p.id]}
            title={!credentials[p.id] ? 'Add API key first' : undefined}
          >
            {p.label}{!credentials[p.id] ? ' (no API key)' : ''}
          </option>
        ))}
      </select>

      <label>Model</label>
      <select
        value={value?.model ?? ''}
        onChange={(e) => value && onChange(value.providerId, e.target.value)}
        disabled={!value}
      >
        <option value="" disabled>Choose a model</option>
        {eligibleModels.map((m) => (
          <option key={m.id} value={m.id}>{m.label}</option>
        ))}
      </select>

      {kind === 'image' && activeProvider && (
        <small className="supported-sizes">
          Available aspect ratios: {activeProvider.supportedOutputSizes.join(', ')}
        </small>
      )}
    </div>
  );
}
