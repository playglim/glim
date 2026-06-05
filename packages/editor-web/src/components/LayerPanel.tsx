import { useEditorStore } from '../stores/editor.store.js';

const LAYERS = [
  { id: 'tiles', label: 'Main Layer', variant: 'tiles' },
  { id: 'collision', label: 'Collision', variant: 'collision' },
] as const;

export function LayerPanel() {
  const layerVisibility = useEditorStore((s) => s.layerVisibility);
  const toggleLayerVisibility = useEditorStore((s) => s.toggleLayerVisibility);
  return (
    <div className="layer-panel">
      <label className="prompt-label">Layers</label>
      <div className="layer-list">
        {LAYERS.map((layer) => {
          const isVisible = layerVisibility[layer.id];
          return (
            <button key={layer.id}
              className={`layer-item layer-item--${layer.variant} ${isVisible ? 'visible' : 'hidden'}`}
              onClick={() => toggleLayerVisibility(layer.id)}
              aria-pressed={isVisible}>
              <span className="layer-status" aria-hidden="true" />
              <span className="layer-name">{layer.label}</span>
              <span className="layer-state">{isVisible ? 'On' : 'Off'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
