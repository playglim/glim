import { useGenerationStore } from '../stores/generation.store.js';
import { ASPECT_RATIOS } from '@embers/shared';

const ratioKeys = [...Object.keys(ASPECT_RATIOS), 'custom'];

export function AspectRatioSelector() {
  const aspectRatio = useGenerationStore((s) => s.aspectRatio);
  const setAspectRatio = useGenerationStore((s) => s.setAspectRatio);
  return (
    <div className="aspect-ratio-selector">
      <label className="prompt-label" style={{ color: '#64748b' }}>Aspect Ratio</label>
      <div className="ratio-buttons">
        {ratioKeys.map((key) => (
          <button key={key} className={`ratio-btn ${aspectRatio === key ? 'active' : ''}`}
            onClick={() => setAspectRatio(key)}>{key}</button>
        ))}
      </div>
    </div>
  );
}
