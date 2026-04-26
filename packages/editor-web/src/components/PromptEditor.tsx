import { useRef, useState } from 'react';
import { useGenerationStore } from '../stores/generation.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { useEditorStore } from '../stores/editor.store.js';
import { useSettingsStore } from '../stores/settings.store.js';
import { api } from '../api/client.js';
import { SKETCH_COLORS } from '@playglim/shared';

export function PromptEditor() {
  const ready = useSettingsStore((s) => s.isReadyToGenerate());
  const openSettings = useSettingsStore((s) => s.openModal);
  const currentLevel = useLevelStore((s) => s.currentLevel);
  const updateCurrentLevel = useLevelStore((s) => s.updateCurrentLevel);
  const userDescription = useGenerationStore((s) => s.userDescription);
  const setUserDescription = useGenerationStore((s) => s.setUserDescription);
  const processedPrompt = useGenerationStore((s) => s.processedPrompt);
  const phase = useGenerationStore((s) => s.phase);
  const generateImage = useGenerationStore((s) => s.generateImage);
  const selectedArea = useEditorStore((s) => s.selectedArea);
  const colorMap = useGenerationStore((s) => s.colorMap);
  const setColorDescription = useGenerationStore((s) => s.setColorDescription);

  const styleDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const themeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleStyleChange = (value: string) => {
    if (!currentLevel) return;
    updateCurrentLevel({ stylePrompt: value });
    if (styleDebounceRef.current) clearTimeout(styleDebounceRef.current);
    styleDebounceRef.current = setTimeout(() => {
      api.updateLevel(currentLevel.id, { stylePrompt: value });
    }, 1000);
  };

  const handleThemeChange = (value: string) => {
    if (!currentLevel) return;
    updateCurrentLevel({ themePrompt: value });
    if (themeDebounceRef.current) clearTimeout(themeDebounceRef.current);
    themeDebounceRef.current = setTimeout(() => {
      api.updateLevel(currentLevel.id, { themePrompt: value });
    }, 1000);
  };

  const refreshTiles = useEditorStore((s) => s.refreshTiles);
  const exportSketch = useEditorStore((s) => s.exportSketch);
  const clearSketch = useEditorStore((s) => s.clearSketch);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);

  const handlePreview = async () => {
    if (!selectedArea || !currentLevel) return;
    setIsLoadingPreview(true);
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const sketchImage = await exportSketch();
      const url = await api.generatePreview({
        levelId: currentLevel.id,
        x: selectedArea.x, y: selectedArea.y,
        width: Math.round(selectedArea.width), height: Math.round(selectedArea.height),
        sketchImage,
      });
      setPreviewUrl(url);
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleGenerate = async () => {
    if (!selectedArea || !currentLevel) return;
    const sketchImage = await exportSketch();
    try {
      await generateImage({
        levelId: currentLevel.id,
        x: selectedArea.x, y: selectedArea.y,
        width: Math.round(selectedArea.width), height: Math.round(selectedArea.height),
        sketchImage,
        stylePrompt: currentLevel.stylePrompt ?? '',
        themePrompt: currentLevel.themePrompt ?? '',
      });
      clearSketch();
      refreshTiles();
    } catch (err) {
      if (err instanceof Error && err.message.includes('ProvidersNotConfigured')) {
        openSettings();
        return;
      }
      throw err;
    }
  };

  const isBusy = phase !== 'idle';
  const generateLabel = phase === 'processing-prompt' ? 'Processing prompt...'
    : phase === 'generating-image' ? 'Generating image...'
    : '🚀 Generate image';

  if (!currentLevel) return null;

  return (
    <div className="prompt-editor">
      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#3b7ddd' }}>Style</label>
        <textarea className="prompt-textarea" value={currentLevel.stylePrompt ?? ''}
          onChange={(e) => handleStyleChange(e.target.value)}
          placeholder="Describe the visual style..." rows={3} />
      </div>

      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#10b981' }}>Theme</label>
        <textarea className="prompt-textarea" value={currentLevel.themePrompt ?? ''}
          onChange={(e) => handleThemeChange(e.target.value)}
          placeholder="Describe the biome / environment..." rows={3} />
      </div>

      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#06b6d4' }}>Scene</label>
        <textarea className="prompt-textarea" value={userDescription}
          onChange={(e) => setUserDescription(e.target.value)}
          placeholder="Describe the specific scene to generate..." rows={4} />
      </div>

      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#a78bfa' }}>Sketch Color Meanings</label>
        {SKETCH_COLORS.map((c) => (
          <div key={c.hex} className="color-map-row">
            <span className="color-map-swatch" style={{ background: c.hex }} />
            <span className="color-map-hex">{c.hex}</span>
            <input className="color-map-input" value={colorMap[c.hex] ?? ''}
              onChange={(e) => setColorDescription(c.hex, e.target.value)}
              placeholder={c.label} />
          </div>
        ))}
      </div>

      <button className="prompt-btn generate-btn" onClick={handleGenerate}
        disabled={!userDescription || !selectedArea || isBusy || !currentLevel || !ready}
        title={!ready ? 'Configure an AI provider in Settings' : undefined}>
        {generateLabel}
      </button>

      {processedPrompt && (
        <div className="prompt-section">
          <label className="prompt-label" style={{ color: '#f59e0b' }}>Processed prompt</label>
          <textarea className="prompt-textarea" value={processedPrompt} readOnly rows={4}
            style={{ color: '#8a96a3', fontSize: '11px' }} />
        </div>
      )}

      <button className="prompt-btn preview-btn" onClick={handlePreview}
        disabled={!selectedArea || !currentLevel || isLoadingPreview || isBusy}>
        {isLoadingPreview ? 'Loading...' : 'Preview input image'}
      </button>

      {previewUrl && (
        <div className="prompt-section">
          <label className="prompt-label" style={{ color: '#8b5cf6' }}>Input image (sent to AI)</label>
          <img src={previewUrl} alt="Preview" className="preview-image" />
        </div>
      )}

      {!selectedArea && <p className="prompt-hint">Select an area on the canvas first (⬒ tool)</p>}
    </div>
  );
}
