import { useEditorStore } from '../stores/editor.store.js';

const LAYERS = [
  { id: 'tiles', label: 'Tiles (AI)', color: '#06b6d4' },
  { id: 'sketch', label: 'Sketch', color: '#8b5cf6' },
  { id: 'collision-wall', label: 'Collisions — Wall', color: '#22c55e' },
  { id: 'collision-hazard', label: 'Collisions — Hazard', color: '#ef4444' },
  { id: 'collision-water', label: 'Collisions — Water', color: '#3b82f6' },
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
            <span>{layerVisibility[layer.id] ? '👁️' : '👁️‍🗨️'}</span>
            <span>{layer.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
