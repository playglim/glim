import { PROMPT_PRESETS, type PromptPreset } from '@playglim/shared';

interface PresetGalleryDialogProps {
  onSelect: (preset: PromptPreset) => void;
  onClose: () => void;
}

export function PresetGalleryDialog({ onSelect, onClose }: PresetGalleryDialogProps) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal--presets" role="dialog" aria-modal="true"
        aria-labelledby="presets-modal-title" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2 id="presets-modal-title">Browse examples</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">&times;</button>
        </header>
        <p className="modal-status">Pick a starting style and theme. You can edit both afterwards.</p>
        <div className="preset-grid">
          {PROMPT_PRESETS.map((p) => (
            <button key={p.id} type="button" className="preset-card" onClick={() => onSelect(p)}>
              <span className="preset-card-image">
                <img src={`/preset-previews/${p.id}.webp`} alt={p.name} loading="lazy"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              </span>
              <span className="preset-card-name">{p.name}</span>
              <span className="preset-card-excerpt">{p.stylePrompt}</span>
              <span className="preset-card-excerpt">{p.themePrompt}</span>
            </button>
          ))}
        </div>
        <footer className="modal-footer">
          <button className="toolbar-action" onClick={onClose}>Close</button>
        </footer>
      </div>
    </div>
  );
}
