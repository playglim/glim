import { useSettingsStore } from '../stores/settings.store.js';
import { ProviderActiveSelect } from './ProviderActiveSelect.js';

export function GenerationPane() {
  const { providers, credentials, active, setActive } = useSettingsStore();

  return (
    <>
      <h3>Generation</h3>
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
    </>
  );
}
