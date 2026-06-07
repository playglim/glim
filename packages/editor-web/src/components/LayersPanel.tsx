import { useEffect, useRef, useState } from 'react';
import { useEditorStore, layerVis } from '../stores/editor.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { api } from '../api/client.js';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog.js';
import type { Layer } from '@playglim/shared';

const PROPS_PATCH_DELAY = 400;

export function LayersPanel() {
  const level = useLevelStore((s) => s.currentLevel);
  const addLayer = useLevelStore((s) => s.addLayer);
  const renameLayer = useLevelStore((s) => s.renameLayer);
  const updateLayerProps = useLevelStore((s) => s.updateLayerProps);
  const reorderLayers = useLevelStore((s) => s.reorderLayers);
  const deleteLayer = useLevelStore((s) => s.deleteLayer);

  const activeLayerId = useEditorStore((s) => s.activeLayerId);
  const setActiveLayerId = useEditorStore((s) => s.setActiveLayerId);
  const visibility = useEditorStore((s) => s.layerVisibility);
  const toggleGroup = useEditorStore((s) => s.toggleLayerGroupVisible);
  const toggleChannel = useEditorStore((s) => s.toggleLayerChannelVisible);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [dragId, setDragId] = useState<string | null>(null);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);
  const committingRename = useRef(false);

  // Slider values are displayed from a local draft and persisted debounced,
  // so dragging does not fire a PATCH per tick.
  const [draftProps, setDraftProps] = useState<{ opacity?: number; parallax?: number }>({});
  const draftRef = useRef<{ opacity?: number; parallax?: number }>({});
  const patchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (patchTimer.current) clearTimeout(patchTimer.current);
  }, []);

  useEffect(() => {
    if (patchTimer.current) clearTimeout(patchTimer.current);
    draftRef.current = {};
    setDraftProps({});
  }, [activeLayerId]);

  if (!level?.layers) return null;

  // Top of the list = closest to camera = highest order.
  const sorted: Layer[] = [...level.layers].sort((a: Layer, b: Layer) => b.order - a.order);
  const selected: Layer | undefined = level.layers.find((l: Layer) => l.id === activeLayerId);
  const isSelectedSpawn = !!selected && selected.id === level.spawnLayerId;

  const commitRename = async () => {
    if (committingRename.current) return;
    committingRename.current = true;
    try {
      if (editingId && editName.trim()) await renameLayer(editingId, editName.trim());
      setEditingId(null);
    } finally {
      committingRename.current = false;
    }
  };

  const changeProp = (data: { opacity?: number } | { parallax?: number }) => {
    if (!selected) return;
    draftRef.current = { ...draftRef.current, ...data };
    setDraftProps(draftRef.current);
    if (patchTimer.current) clearTimeout(patchTimer.current);
    const id = selected.id;
    patchTimer.current = setTimeout(() => {
      const payload = draftRef.current;
      draftRef.current = {};
      setDraftProps({});
      void updateLayerProps(id, payload);
    }, PROPS_PATCH_DELAY);
  };

  const handleAdd = async () => {
    const layer = await addLayer(`Layer ${level.layers.length + 1}`);
    if (layer) setActiveLayerId(layer.id);
  };

  const requestDelete = async () => {
    if (!selected || selected.id === level.spawnLayerId) return;
    const stats = await api.getLayerStats(selected.id);
    setConfirmMessage(
      `Delete layer "${selected.name}"? This removes ${stats.tiles} tiles and ${stats.collisions} collision shapes.`,
    );
  };

  const confirmDelete = async () => {
    setConfirmMessage(null);
    if (!selected) return;
    const deletedId = selected.id;
    await deleteLayer(deletedId);
    const remaining = level.layers.filter((l: Layer) => l.id !== deletedId);
    setActiveLayerId(level.spawnLayerId ?? remaining[0]?.id ?? null);
  };

  const handleDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const topFirst = sorted.map((l) => l.id);
    const from = topFirst.indexOf(dragId);
    const to = topFirst.indexOf(targetId);
    topFirst.splice(from, 1);
    topFirst.splice(to, 0, dragId);
    // API expects bottom-to-top (order = index), so reverse the displayed order.
    void reorderLayers([...topFirst].reverse());
    setDragId(null);
  };

  return (
    <div className="layers-panel">
      <div className="layers-header">
        <label className="prompt-label">Layers</label>
        <button className="layers-add-btn" onClick={() => void handleAdd()} title="Add layer">+ Add</button>
      </div>
      <ul className="layers-list" aria-label="Layers">
        {sorted.map((layer) => {
          const vis = layerVis(visibility, layer.id);
          const isActive = layer.id === activeLayerId;
          const isSpawn = layer.id === level.spawnLayerId;
          const isExpanded = expanded[layer.id] ?? false;
          return (
            <li key={layer.id}
              className={`layer-row ${isActive ? 'active' : ''} ${vis.group ? '' : 'is-hidden'}`}
              draggable={editingId !== layer.id}
              onDragStart={() => setDragId(layer.id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(layer.id)}
              onClick={() => setActiveLayerId(layer.id)}
              aria-current={isActive || undefined}>
              <div className="layer-row-main">
                <button className="layer-expand" aria-label={isExpanded ? 'Collapse channels' : 'Expand channels'}
                  aria-expanded={isExpanded}
                  onClick={(e) => { e.stopPropagation(); setExpanded((m) => ({ ...m, [layer.id]: !isExpanded })); }}>
                  {isExpanded ? 'v' : '>'}
                </button>
                {editingId === layer.id ? (
                  <input className="layer-name-input" autoFocus value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onBlur={() => void commitRename()}
                    onKeyDown={(e) => { if (e.key === 'Enter') void commitRename(); if (e.key === 'Escape') setEditingId(null); }}
                    onClick={(e) => e.stopPropagation()} />
                ) : (
                  <span className="layer-name"
                    onDoubleClick={(e) => { e.stopPropagation(); setEditingId(layer.id); setEditName(layer.name); }}>
                    {layer.name}
                  </span>
                )}
                {isSpawn && <span className="layer-spawn-marker" title="Spawn layer">spawn</span>}
                <button className={`layer-eye ${vis.group ? 'on' : 'off'}`}
                  aria-label={vis.group ? 'Hide layer' : 'Show layer'} aria-pressed={vis.group}
                  onClick={(e) => { e.stopPropagation(); toggleGroup(layer.id); }}>
                  {vis.group ? 'On' : 'Off'}
                </button>
              </div>
              {isExpanded && (
                <div className="layer-channels">
                  {(['tiles', 'collision'] as const).map((channel) => (
                    <div key={channel} className="layer-channel">
                      <span className="layer-channel-name">{channel === 'tiles' ? 'Tiles' : 'Collision'}</span>
                      <button className={`layer-eye ${vis[channel] ? 'on' : 'off'}`}
                        aria-label={`${vis[channel] ? 'Hide' : 'Show'} ${channel}`} aria-pressed={vis[channel]}
                        onClick={(e) => { e.stopPropagation(); toggleChannel(layer.id, channel); }}>
                        {vis[channel] ? 'On' : 'Off'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {selected && (
        <div className="layer-props">
          <div className="layer-prop">
            <label htmlFor="layer-opacity">Opacity</label>
            <input id="layer-opacity" type="range" min={0} max={1} step={0.05}
              value={draftProps.opacity ?? selected.opacity}
              onChange={(e) => changeProp({ opacity: Number(e.target.value) })} />
            <span className="layer-prop-value">{Math.round((draftProps.opacity ?? selected.opacity) * 100)}%</span>
          </div>
          <div className="layer-prop">
            <label htmlFor="layer-parallax">Parallax</label>
            <input id="layer-parallax" type="range" min={0} max={2} step={0.05}
              value={draftProps.parallax ?? selected.parallax}
              disabled={isSelectedSpawn}
              aria-describedby={isSelectedSpawn ? 'layer-parallax-hint' : undefined}
              onChange={(e) => changeProp({ parallax: Number(e.target.value) })} />
            <span className="layer-prop-value">{(draftProps.parallax ?? selected.parallax).toFixed(2)}</span>
          </div>
          {isSelectedSpawn && (
            <p id="layer-parallax-hint" className="layer-prop-hint">Spawn layer is locked to parallax 1</p>
          )}
          <button className="layer-delete-btn" onClick={() => void requestDelete()}
            disabled={selected.id === level.spawnLayerId || level.layers.length <= 1}
            title={selected.id === level.spawnLayerId ? 'Move the spawn point first' : 'Delete layer'}>
            Delete layer
          </button>
        </div>
      )}
      {confirmMessage && (
        <ConfirmDeleteDialog
          message={confirmMessage}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setConfirmMessage(null)}
        />
      )}
    </div>
  );
}
