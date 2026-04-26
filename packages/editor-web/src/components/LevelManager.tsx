import { useEffect, useState } from 'react';
import { useLevelStore } from '../stores/level.store.js';

export function LevelManager() {
  const levels = useLevelStore((s) => s.levels);
  const currentLevel = useLevelStore((s) => s.currentLevel);
  const loadLevels = useLevelStore((s) => s.loadLevels);
  const selectLevel = useLevelStore((s) => s.selectLevel);
  const createLevel = useLevelStore((s) => s.createLevel);

  const [showNewLevel, setShowNewLevel] = useState(false);
  const [newLevelName, setNewLevelName] = useState('');
  const [isCreatingLevel, setIsCreatingLevel] = useState(false);

  useEffect(() => {
    loadLevels();
  }, []);

  const handleCreateLevel = async () => {
    if (!newLevelName.trim()) return;
    setIsCreatingLevel(true);
    try {
      await createLevel(newLevelName.trim());
      setNewLevelName('');
      setShowNewLevel(false);
    } finally {
      setIsCreatingLevel(false);
    }
  };

  return (
    <div className="project-manager">
      {/* Level row */}
      <div className="pm-row">
        <span className="pm-label">Level:</span>
        {levels.length > 0 ? (
          <select
            className="pm-select"
            value={currentLevel?.id ?? ''}
            onChange={(e) => {
              const l = levels.find((l) => l.id === e.target.value);
              if (l) selectLevel(l);
            }}
          >
            {!currentLevel && <option value="">— select —</option>}
            {levels.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
          </select>
        ) : (
          <span className="pm-empty">No levels</span>
        )}
        <button className="pm-new-btn" onClick={() => setShowNewLevel((v) => !v)}>
          {showNewLevel ? 'Cancel' : '+ New'}
        </button>
      </div>

      {showNewLevel && (
        <div className="pm-inline-form">
          <input
            className="pm-input"
            placeholder="Level name"
            value={newLevelName}
            onChange={(e) => setNewLevelName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreateLevel()}
          />
          <button
            className="pm-create-btn"
            onClick={handleCreateLevel}
            disabled={isCreatingLevel || !newLevelName.trim()}
          >
            {isCreatingLevel ? 'Creating...' : 'Create Level'}
          </button>
        </div>
      )}
    </div>
  );
}
