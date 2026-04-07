import { useGenerationStore } from '../stores/generation.store.js';
import { useEditorStore } from '../stores/editor.store.js';
import { ASPECT_RATIOS, IMAGE_SIZES, type ImageSizeKey } from '@embers/shared';

const ratioKeys = [...Object.keys(ASPECT_RATIOS), 'custom'];
const imageSizeKeys = Object.keys(IMAGE_SIZES) as ImageSizeKey[];

export function AspectRatioSelector() {
  const aspectRatio = useGenerationStore((s) => s.aspectRatio);
  const setAspectRatio = useGenerationStore((s) => s.setAspectRatio);
  const imageSize = useEditorStore((s) => s.imageSize);
  const setImageSize = useEditorStore((s) => s.setImageSize);

  return (
    <div className="aspect-ratio-selector">
      <label className="prompt-label" style={{ color: '#64748b' }}>Aspect Ratio</label>
      <div className="ratio-buttons">
        {ratioKeys.map((key) => (
          <button key={key} className={`ratio-btn ${aspectRatio === key ? 'active' : ''}`}
            onClick={() => setAspectRatio(key)}>{key}</button>
        ))}
      </div>

      <label className="prompt-label" style={{ color: '#64748b', marginTop: 8 }}>Image Size</label>
      <div className="ratio-buttons">
        {imageSizeKeys.map((key) => (
          <button key={key} className={`ratio-btn ${imageSize === key ? 'active' : ''}`}
            onClick={() => setImageSize(key)}>{key}</button>
        ))}
      </div>
    </div>
  );
}
