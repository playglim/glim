import { useEditorStore, type ToolType, type CollisionShapeType } from '../stores/editor.store.js';
import { SKETCH_COLORS, type TileLayer } from '@playglim/shared';

const LAYERS: { id: TileLayer; label: string }[] = [
  { id: 'BACKGROUND', label: 'BG' },
  { id: 'GAME', label: 'Game' },
  { id: 'FOREGROUND', label: 'FG' },
];

const TOOLS: { id: ToolType; icon: string; label: string }[] = [
  { id: 'pan', icon: '\u270B', label: 'Pan' },
  { id: 'select-area', icon: '\u2B12', label: 'Select Area' },
  { id: 'sketch-brush', icon: '\uD83D\uDD8C\uFE0F', label: 'Sketch Brush' },
  { id: 'collision-polygon', icon: '\uD83D\uDCD0', label: 'Collision' },
  { id: 'place-spawn', icon: '\uD83D\uDCCD', label: 'Place Spawn' },
];

const COLLISION_TYPES = [
  { id: 'WALL' as const, color: '#22c55e', label: 'Wall' },
  { id: 'HAZARD' as const, color: '#ef4444', label: 'Hazard' },
  { id: 'WATER' as const, color: '#3b82f6', label: 'Water' },
  { id: 'EXIT' as const, color: '#facc15', label: 'Exit' },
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
  const brushSize = useEditorStore((s) => s.brushSize);
  const setBrushSize = useEditorStore((s) => s.setBrushSize);
  const activeCollisionType = useEditorStore((s) => s.activeCollisionType);
  const setActiveCollisionType = useEditorStore((s) => s.setActiveCollisionType);
  const collisionShapeType = useEditorStore((s) => s.collisionShapeType);
  const setCollisionShapeType = useEditorStore((s) => s.setCollisionShapeType);
  const expanded = useEditorStore((s) => s.leftToolbarExpanded);
  const toggleExpanded = useEditorStore((s) => s.toggleLeftToolbar);
  const activeTileLayer = useEditorStore((s) => s.activeTileLayer);
  const setActiveTileLayer = useEditorStore((s) => s.setActiveTileLayer);

  return (
    <aside className={`left-toolbar ${expanded ? 'expanded' : 'collapsed'}`}>
      <button className="toolbar-toggle" onClick={toggleExpanded} title={expanded ? 'Collapse' : 'Expand'}>
        {expanded ? '\u00AB' : '\u00BB'}
      </button>

      <div className="layer-switcher">
        {LAYERS.map((l) => (
          <button key={l.id}
            className={`layer-btn ${activeTileLayer === l.id ? "active" : ""}`}
            onClick={() => setActiveTileLayer(l.id)}
            title={`New tiles will go to layer: ${l.id}`}>
            {l.label}
          </button>
        ))}
      </div>
      <div className="tool-divider" />

      {TOOLS.map((tool) => (
        <button key={tool.id} className={`tool-btn ${activeTool === tool.id ? 'active' : ''}`}
          onClick={() => setTool(tool.id)} title={tool.label}>
          <span className="tool-icon">{tool.icon}</span>
          {expanded && <span className="tool-label">{tool.label}</span>}
        </button>
      ))}

      {activeTool === 'sketch-brush' && (
        <>
          <div className="tool-divider" />
          <div className="tool-subsection">
            {expanded && <span className="subsection-label">Color</span>}
            <div className="swatch-row">
              {SKETCH_COLORS.map((c) => (
                <button key={c.hex} className={`color-swatch ${activeSketchColor === c.hex ? 'active' : ''}`}
                  style={{ background: c.hex }} onClick={() => setActiveSketchColor(c.hex)} title={c.label} />
              ))}
            </div>
          </div>
          <div className="tool-subsection">
            {expanded && <span className="subsection-label">Brush</span>}
            <input type="range" className="brush-slider" min={2} max={80} value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))} title={`Brush: ${brushSize}px`} />
            <span className="brush-size-label">{brushSize}px</span>
          </div>
          <div className="tool-divider" />
          <button className="tool-btn" onClick={onClearSketch} title="Clear Sketch">
            <span className="tool-icon">{'\uD83D\uDDD1\uFE0F'}</span>
            {expanded && <span className="tool-label">Clear</span>}
          </button>
        </>
      )}

      {activeTool === 'collision-polygon' && (
        <>
          <div className="tool-divider" />
          <div className="tool-subsection">
            {expanded && <span className="subsection-label">Type</span>}
            {COLLISION_TYPES.map((ct) => (
              <button key={ct.id} className={`collision-type-btn ${activeCollisionType === ct.id ? 'active' : ''}`}
                style={{ borderColor: ct.color }} onClick={() => setActiveCollisionType(ct.id)} title={ct.label}>
                <span style={{ color: ct.color }}>{expanded ? ct.label : ct.label[0]}</span>
              </button>
            ))}
          </div>
          <div className="tool-divider" />
          <div className="tool-subsection">
            {expanded && <span className="subsection-label">Shape</span>}
            {SHAPE_TYPES.map((st) => (
              <button key={st.id} className={`tool-btn ${collisionShapeType === st.id ? 'active' : ''}`}
                onClick={() => setCollisionShapeType(st.id)} title={st.label}>
                <span className="tool-icon">{st.icon}</span>
                {expanded && <span className="tool-label">{st.label}</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </aside>
  );
}
