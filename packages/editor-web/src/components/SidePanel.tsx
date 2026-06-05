import { LevelManager } from './LevelManager.js';
import { PromptEditor } from './PromptEditor.js';
import { AspectRatioSelector } from './AspectRatioSelector.js';
import { LayerPanel } from './LayerPanel.js';
import { useLevelStore } from '../stores/level.store.js';

export function SidePanel() {
  const hasLevel = useLevelStore((s) => Boolean(s.currentLevel));
  return (
    <aside className="side-panel" aria-label="Level properties">
      <LevelManager />
      <hr className="panel-divider" />
      <div className={hasLevel ? undefined : 'is-disabled'} inert={!hasLevel}>
        <PromptEditor />
        <AspectRatioSelector />
        <hr className="panel-divider" />
        <LayerPanel />
      </div>
    </aside>
  );
}
