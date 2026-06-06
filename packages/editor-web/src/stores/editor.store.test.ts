import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore, layerVis } from './editor.store.js';

describe('editor store layers', () => {
  beforeEach(() => {
    useEditorStore.setState({ activeLayerId: null, layerVisibility: {} });
  });

  it('tracks the active layer id', () => {
    useEditorStore.getState().setActiveLayerId('layer-1');
    expect(useEditorStore.getState().activeLayerId).toBe('layer-1');
  });

  it('defaults all visibility channels to true', () => {
    expect(layerVis(useEditorStore.getState().layerVisibility, 'unknown'))
      .toEqual({ group: true, tiles: true, collision: true });
  });

  it('toggles group and channel visibility independently', () => {
    const s = useEditorStore.getState();
    s.toggleLayerGroupVisible('layer-1');
    s.toggleLayerChannelVisible('layer-1', 'collision');
    const vis = layerVis(useEditorStore.getState().layerVisibility, 'layer-1');
    expect(vis.group).toBe(false);
    expect(vis.tiles).toBe(true);
    expect(vis.collision).toBe(false);
  });
});
