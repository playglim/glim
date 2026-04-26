import { useEffect } from 'react';
import { useGenerationStore } from '../stores/generation.store.js';
import { OUTPUT_SIZES, REGION_SCALES, type OutputSizeKey, type RegionScaleKey } from '@playglim/shared';
import { useSettingsStore } from '../stores/settings.store.js';

const sizeKeys = Object.keys(OUTPUT_SIZES) as OutputSizeKey[];
const scaleKeys = Object.keys(REGION_SCALES) as RegionScaleKey[];

export function AspectRatioSelector() {
  const outputSize = useGenerationStore((s) => s.outputSize);
  const setOutputSize = useGenerationStore((s) => s.setOutputSize);
  const regionScale = useGenerationStore((s) => s.regionScale);
  const setRegionScale = useGenerationStore((s) => s.setRegionScale);

  const activeImage = useSettingsStore((s) => s.active.image);
  const providers = useSettingsStore((s) => s.providers);
  const supported = activeImage
    ? (providers.find((p) => p.id === activeImage.providerId)?.supportedOutputSizes ?? []) as OutputSizeKey[]
    : [];

  useEffect(() => {
    if (supported.length === 0) return;
    if (!supported.includes(outputSize)) {
      setOutputSize(supported[0]);
    }
  }, [supported, outputSize, setOutputSize]);

  const visibleSizeKeys = supported.length > 0 ? sizeKeys.filter((k) => supported.includes(k)) : sizeKeys;

  return (
    <div className="aspect-ratio-selector">
      <label className="prompt-label" style={{ color: '#64748b' }}>Aspect Ratio</label>
      <div className="ratio-buttons">
        {visibleSizeKeys.map((key) => (
          <button key={key} className={`ratio-btn ${outputSize === key ? 'active' : ''}`}
            onClick={() => setOutputSize(key)}>{OUTPUT_SIZES[key].label}</button>
        ))}
      </div>

      <label className="prompt-label" style={{ color: '#64748b', marginTop: 8 }}>Region Size</label>
      <div className="ratio-buttons">
        {scaleKeys.map((key) => (
          <button key={key} className={`ratio-btn ${regionScale === key ? 'active' : ''}`}
            onClick={() => setRegionScale(key)}>{REGION_SCALES[key].label}</button>
        ))}
      </div>
    </div>
  );
}
