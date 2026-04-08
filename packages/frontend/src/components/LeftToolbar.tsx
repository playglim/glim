import { useEditorStore, type ToolType, type CollisionShapeType } from '../stores/editor.store.js';
import { SKETCH_COLORS } from '@embers/shared';

const TOOLS: { id: ToolType; icon: string; label: string }[] = [
  { id: 'pan', icon: '\u270B', label: 'Pan' },
  { id: 'select-area', icon: '\u2B12', label: 'Select Area' },
  { id: 'sketch-brush', icon: '\uD83D\uDD8C\uFE0F', label: 'Sketch Brush' },
  { id: 'collision-polygon', icon: '\uD83D\uDCD0', label: 'Collision Polygon' },
];

const COLLISION_TYPES = [
  { id: 'WALL' as const, color: '#22c55e', label: 'Wall' },
  { id: 'HAZARD' as const, color: '#ef4444', label: 'Hazard' },
  { id: 'WATER' as const, color: '#3b82f6', label: 'Water' },
];

const SHAPE_TYPES: { id: CollisionShapeType; icon: string; label: string }[] = [
  { id: 'polygon', icon: '\u25B3', label: 'Polygon' },
  { id: 'rectangle', icon: '\u25A1', label: 'Rectangle' },
  { id: 'circle', icon: '\u25CB', label: 'Circle' },
];

interface LeftToolbarProps {
  onClearSketch?: () => void;
}

export function LeftToolbar({ onClearSketch }: LeftToolbarProps) {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setTool = useEditorStore((s) => s.setTool);
  const activeSketchColor = useEditorStore((s) => s.activeSketchColor);
  const setActiveSketchColor = useEditorStore((s) => s.setActiveSketchColor);
  const activeCollisionType = useEditorStore((s) => s.activeCollisionType);
  const setActiveCollisionType = useEditorStore((s) => s.setActiveCollisionType);
  const collisionShapeType = useEditorStore((s) => s.collisionShapeType);
  const setCollisionShapeType = useEditorStore((s) => s.setCollisionShapeType);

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
          <div className="tool-divider" />
          <button className="tool-btn" onClick={onClearSketch} title="Clear Sketch">
            {'\uD83D\uDDD1\uFE0F'}
          </button>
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
          <div className="tool-divider" />
          {SHAPE_TYPES.map((st) => (
            <button key={st.id} className={`tool-btn ${collisionShapeType === st.id ? 'active' : ''}`}
              onClick={() => setCollisionShapeType(st.id)} title={st.label}>
              {st.icon}
            </button>
          ))}
        </>
      )}
    </aside>
  );
}
