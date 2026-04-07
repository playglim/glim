import { useEditorStore, type ToolType } from '../stores/editor.store.js';
import { SKETCH_COLORS } from '@embers/shared';

const TOOLS: { id: ToolType; icon: string; label: string }[] = [
  { id: 'pan', icon: '✋', label: 'Pan' },
  { id: 'select-area', icon: '⬒', label: 'Select Area' },
  { id: 'sketch-brush', icon: '🖌️', label: 'Sketch Brush' },
  { id: 'collision-polygon', icon: '📐', label: 'Collision Polygon' },
];

const COLLISION_TYPES = [
  { id: 'WALL' as const, color: '#22c55e', label: 'Wall' },
  { id: 'HAZARD' as const, color: '#ef4444', label: 'Hazard' },
  { id: 'WATER' as const, color: '#3b82f6', label: 'Water' },
];

export function LeftToolbar() {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setTool = useEditorStore((s) => s.setTool);
  const activeSketchColor = useEditorStore((s) => s.activeSketchColor);
  const setActiveSketchColor = useEditorStore((s) => s.setActiveSketchColor);
  const activeCollisionType = useEditorStore((s) => s.activeCollisionType);
  const setActiveCollisionType = useEditorStore((s) => s.setActiveCollisionType);

  return (
    <aside className="left-toolbar">
      {TOOLS.map((tool) => (
        <button key={tool.id} className={`tool-btn ${activeTool === tool.id ? 'active' : ''}`}
          onClick={() => setTool(tool.id)} title={tool.label}>
          {tool.icon}
        </button>
      ))}

      {activeTool === 'sketch-brush' && (
        <>
          <div className="tool-divider" />
          {SKETCH_COLORS.map((c) => (
            <button key={c.hex} className={`color-swatch ${activeSketchColor === c.hex ? 'active' : ''}`}
              style={{ background: c.hex }} onClick={() => setActiveSketchColor(c.hex)} title={c.label} />
          ))}
        </>
      )}

      {activeTool === 'collision-polygon' && (
        <>
          <div className="tool-divider" />
          {COLLISION_TYPES.map((ct) => (
            <button key={ct.id} className={`collision-type-btn ${activeCollisionType === ct.id ? 'active' : ''}`}
              style={{ borderColor: ct.color }} onClick={() => setActiveCollisionType(ct.id)} title={ct.label}>
              <span style={{ color: ct.color }}>{ct.label[0]}</span>
            </button>
          ))}
        </>
      )}
    </aside>
  );
}
