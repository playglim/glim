import { useEditorStore } from '../stores/editor.store.js';

const LAYERS = [
  { id: 'tiles', label: 'Main Layer', color: '#3b7ddd' },
  { id: 'collision', label: 'Collision', color: '#22c55e' },
];

export function LayerPanel() {
  const layerVisibility = useEditorStore((s) => s.layerVisibility);
  const toggleLayerVisibility = useEditorStore((s) => s.toggleLayerVisibility);
  return (
    <div className="layer-panel">
      <label className="prompt-label" style={{ color: '#64748b' }}>Layers</label>
      <div className="layer-list">
        {LAYERS.map((layer) => (
          <button key={layer.id} className={`layer-item ${layerVisibility[layer.id] ? 'visible' : 'hidden'}`}
            onClick={() => toggleLayerVisibility(layer.id)} style={{ borderLeftColor: layer.color }}>
            <span>{layerVisibility[layer.id] ? '\u{1F441}\uFE0F' : '\u{1F441}\uFE0F\u200D\u{1F5E8}\uFE0F'}</span>
            <span>{layer.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
