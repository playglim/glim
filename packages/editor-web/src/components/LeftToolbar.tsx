import type { ComponentType, SVGProps } from 'react';
import { useEditorStore, type ToolType, type CollisionShapeType } from '../stores/editor.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { SKETCH_COLORS, type TileLayer } from '@playglim/shared';
import {
  PanIcon, SelectAreaIcon, SketchBrushIcon, CollisionIcon, PlaceSpawnIcon, ClearIcon,
  PolygonIcon, RectangleIcon, CircleIcon,
} from './icons.js';

type IconComponent = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

const LAYERS: { id: TileLayer; label: string }[] = [
  { id: 'BACKGROUND', label: 'BG' },
  { id: 'GAME', label: 'Game' },
  { id: 'FOREGROUND', label: 'FG' },
];

const TOOLS: { id: ToolType; Icon: IconComponent; label: string }[] = [
  { id: 'pan', Icon: PanIcon, label: 'Pan' },
  { id: 'select-area', Icon: SelectAreaIcon, label: 'Select Area' },
  { id: 'sketch-brush', Icon: SketchBrushIcon, label: 'Sketch Brush' },
  { id: 'collision-polygon', Icon: CollisionIcon, label: 'Collision' },
  { id: 'place-spawn', Icon: PlaceSpawnIcon, label: 'Place Spawn' },
];

const COLLISION_TYPES: { id: 'WALL' | 'HAZARD' | 'WATER' | 'EXIT'; color: string; label: string; short: string }[] = [
  { id: 'WALL', color: '#22c55e', label: 'Wall', short: 'WA' },
  { id: 'HAZARD', color: '#dc2626', label: 'Hazard', short: 'HZ' },
  { id: 'WATER', color: '#3b82f6', label: 'Water', short: 'WT' },
  { id: 'EXIT', color: '#facc15', label: 'Exit', short: 'EX' },
];

const SHAPE_TYPES: { id: CollisionShapeType; Icon: IconComponent; label: string }[] = [
  { id: 'polygon', Icon: PolygonIcon, label: 'Polygon' },
  { id: 'rectangle', Icon: RectangleIcon, label: 'Rectangle' },
  { id: 'circle', Icon: CircleIcon, label: 'Circle' },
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
  const hasLevel = useLevelStore((s) => Boolean(s.currentLevel));

  return (
    <aside className={`left-toolbar ${expanded ? 'expanded' : 'collapsed'}${hasLevel ? '' : ' is-disabled'}`}
      inert={!hasLevel}
      aria-label="Editor tools">
      <button className="toolbar-toggle" onClick={toggleExpanded}
        title={expanded ? 'Collapse toolbar' : 'Expand toolbar'}
        aria-label={expanded ? 'Collapse toolbar' : 'Expand toolbar'}
        aria-expanded={expanded}>
        {expanded ? '«' : '»'}
      </button>

      <div className="layer-switcher" role="group" aria-label="Tile layer">
        {LAYERS.map((l) => (
          <button key={l.id}
            className={`layer-btn ${activeTileLayer === l.id ? "active" : ""}`}
            onClick={() => setActiveTileLayer(l.id)}
            aria-pressed={activeTileLayer === l.id}
            title={`New tiles will go to layer: ${l.id}`}>
            {l.label}
          </button>
        ))}
      </div>
      <div className="tool-divider" />

      {TOOLS.map((tool, idx) => (
        <button key={tool.id} className={`tool-btn ${activeTool === tool.id ? 'active' : ''}`}
          onClick={() => setTool(tool.id)}
          aria-label={`${tool.label} (shortcut ${idx + 1})`}
          aria-pressed={activeTool === tool.id}
          title={`${tool.label} (${idx + 1})`}>
          <span className="tool-icon"><tool.Icon /></span>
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
          <button className="tool-btn" onClick={onClearSketch}
            aria-label="Clear sketch" title="Clear sketch">
            <span className="tool-icon"><ClearIcon /></span>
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
                style={{ borderColor: ct.color }}
                onClick={() => setActiveCollisionType(ct.id)}
                aria-label={`${ct.label} collision type`}
                aria-pressed={activeCollisionType === ct.id}
                title={ct.label}>
                <span style={{ color: ct.color }}>{expanded ? ct.label : ct.short}</span>
              </button>
            ))}
          </div>
          <div className="tool-divider" />
          <div className="tool-subsection">
            {expanded && <span className="subsection-label">Shape</span>}
            {SHAPE_TYPES.map((st) => (
              <button key={st.id} className={`tool-btn ${collisionShapeType === st.id ? 'active' : ''}`}
                onClick={() => setCollisionShapeType(st.id)}
                aria-label={`${st.label} shape`}
                aria-pressed={collisionShapeType === st.id}
                title={st.label}>
                <span className="tool-icon"><st.Icon /></span>
                {expanded && <span className="tool-label">{st.label}</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </aside>
  );
}
