import { ProjectManager } from './ProjectManager.js';
import { PromptEditor } from './PromptEditor.js';
import { AspectRatioSelector } from './AspectRatioSelector.js';
import { LayerPanel } from './LayerPanel.js';

export function SidePanel() {
  return (
    <aside className="side-panel">
      <ProjectManager />
      <hr className="panel-divider" />
      <PromptEditor />
      <AspectRatioSelector />
      <hr className="panel-divider" />
      <LayerPanel />
    </aside>
  );
}
