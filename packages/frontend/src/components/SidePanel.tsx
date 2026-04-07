import { PromptEditor } from './PromptEditor.js';
import { AspectRatioSelector } from './AspectRatioSelector.js';
import { LayerPanel } from './LayerPanel.js';

export function SidePanel() {
  return (
    <aside className="side-panel">
      <PromptEditor />
      <AspectRatioSelector />
      <hr className="panel-divider" />
      <LayerPanel />
    </aside>
  );
}
