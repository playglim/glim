import { useEffect, useRef, useState } from 'react';
import { useLevelStore } from '../stores/level.store.js';

interface EmptyStateProps {
  onBrowseDemos: () => void;
  onCreateNew: () => void;
}

export function EmptyState({ onBrowseDemos, onCreateNew }: EmptyStateProps) {
  const levels = useLevelStore((s) => s.levels);
  const selectLevel = useLevelStore((s) => s.selectLevel);
  const [showExisting, setShowExisting] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showExisting) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!dropdownRef.current?.contains(e.target as Node)) {
        setShowExisting(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [showExisting]);

  return (
    <div className="canvas-empty-state" role="region" aria-labelledby="empty-title">
      <div className="canvas-empty-card">
        <span className="canvas-empty-eyebrow">Glim editor</span>
        <h2 className="canvas-empty-title" id="empty-title">Make a level</h2>
        <p className="canvas-empty-copy">
          Browse a curated demo to play one in seconds, start a blank canvas
          and write your first prompts, or reopen a level you already made.
        </p>
        <div className="canvas-empty-actions">
          <button className="canvas-empty-action canvas-empty-action--primary"
            onClick={onBrowseDemos}>
            Browse demos
          </button>
          <button className="canvas-empty-action canvas-empty-action--ghost"
            onClick={onCreateNew}>
            Create new level
          </button>
          <div className="canvas-empty-dropdown" ref={dropdownRef}>
            <button className="canvas-empty-action canvas-empty-action--ghost"
              aria-expanded={showExisting}
              onClick={() => setShowExisting((v) => !v)}>
              Open existing level
            </button>
            {showExisting && (
              levels.length > 0 ? (
                <ul className="canvas-empty-levels" aria-label="Existing levels">
                  {levels.map((l) => (
                    <li key={l.id}>
                      <button className="canvas-empty-level" onClick={() => selectLevel(l)}>
                        {l.name}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="canvas-empty-no-levels">No levels yet</p>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
