import { useRef, useState } from 'react';
import { useGenerationStore } from '../stores/generation.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { useEditorStore } from '../stores/editor.store.js';
import { useSettingsStore } from '../stores/settings.store.js';
import { api } from '../api/client.js';
import { SKETCH_COLORS, type PromptPreset } from '@playglim/shared';
import { PresetGalleryDialog } from './PresetGalleryDialog.js';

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
  const sceneMode = useGenerationStore((s) => s.sceneMode);
  const setSceneMode = useGenerationStore((s) => s.setSceneMode);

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

  const applyPreset = (preset: PromptPreset) => {
    if (!currentLevel) return;
    const hasContent =
      Boolean((currentLevel.stylePrompt ?? '').trim()) ||
      Boolean((currentLevel.themePrompt ?? '').trim());
    if (hasContent && !window.confirm('Replace current Style and Theme prompts?')) return;
    if (styleDebounceRef.current) clearTimeout(styleDebounceRef.current);
    if (themeDebounceRef.current) clearTimeout(themeDebounceRef.current);
    updateCurrentLevel({ stylePrompt: preset.stylePrompt, themePrompt: preset.themePrompt });
    api.updateLevel(currentLevel.id, {
      stylePrompt: preset.stylePrompt,
      themePrompt: preset.themePrompt,
    });
    setShowPresets(false);
  };

  const refreshTiles = useEditorStore((s) => s.refreshTiles);
  const exportSketch = useEditorStore((s) => s.exportSketch);
  const clearSketch = useEditorStore((s) => s.clearSketch);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPresets, setShowPresets] = useState(false);

  const handlePreview = async () => {
    if (!selectedArea || !currentLevel) return;
    setIsLoadingPreview(true);
    setError(null);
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed.');
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const handleGenerate = async () => {
    if (!selectedArea || !currentLevel) return;
    setError(null);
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
      setError(err instanceof Error ? err.message : 'Generation failed.');
    }
  };

  const isBusy = phase !== 'idle';
  const generateLabel = phase === 'processing-prompt' ? 'Processing prompt...'
    : phase === 'generating-image' ? 'Generating image...'
    : 'Generate';

  if (!currentLevel) return null;

  return (
    <div className="prompt-editor">
      {!ready && (
        <p className="workflow-hint">
          Add an AI provider key in{' '}
          <button type="button" className="workflow-hint-link" onClick={openSettings}>Settings</button>
          {' '}to enable Generate. Demos work without a key.
        </p>
      )}

      <div className="prompt-section">
        <div className="prompt-label-row">
          <label className="prompt-label">Style</label>
          <button type="button" className="workflow-hint-link" onClick={() => setShowPresets(true)}>
            Browse examples
          </button>
        </div>
        <textarea className="prompt-textarea" value={currentLevel.stylePrompt ?? ''}
          onChange={(e) => handleStyleChange(e.target.value)}
          placeholder="Describe the visual style..." rows={3} />
      </div>

      <div className="prompt-section">
        <label className="prompt-label">Theme</label>
        <textarea className="prompt-textarea" value={currentLevel.themePrompt ?? ''}
          onChange={(e) => handleThemeChange(e.target.value)}
          placeholder="Describe the biome / environment..." rows={3} />
      </div>

      <div className="prompt-section">
        <div className="prompt-label-row">
          <label className="prompt-label">Scene</label>
          <div className="scene-mode-buttons">
            <button type="button"
              className={`ratio-btn ${sceneMode === 'playable' ? 'active' : ''}`}
              onClick={() => setSceneMode('playable')}
              aria-pressed={sceneMode === 'playable'}>
              Playable scene
            </button>
            <button type="button"
              className={`ratio-btn ${sceneMode === 'decoration' ? 'active' : ''}`}
              onClick={() => setSceneMode('decoration')}
              aria-pressed={sceneMode === 'decoration'}>
              Decoration
            </button>
          </div>
        </div>
        {sceneMode === 'decoration' && (
          <p className="scene-mode-hint">Generates visual content without enforcing walkable surfaces.</p>
        )}
        <textarea className="prompt-textarea" value={userDescription}
          onChange={(e) => setUserDescription(e.target.value)}
          placeholder="Describe the specific scene to generate..." rows={4} />
      </div>

      <details className="prompt-section sketch-meanings">
        <summary className="sketch-meanings-summary">Sketch Color Meanings <span className="sketch-meanings-hint">(advanced)</span></summary>
        {SKETCH_COLORS.map((c) => (
          <div key={c.hex} className="color-map-row">
            <span className="color-map-swatch" style={{ background: c.hex }} />
            <span className="color-map-hex">{c.hex}</span>
            <input className="color-map-input" value={colorMap[c.hex] ?? ''}
              onChange={(e) => setColorDescription(c.hex, e.target.value)}
              placeholder={c.label} />
          </div>
        ))}
      </details>

      <button className="prompt-btn generate-btn" onClick={handleGenerate}
        disabled={!userDescription || !selectedArea || isBusy || !currentLevel || !ready}
        title={!ready ? 'Configure an AI provider in Settings' : undefined}
        aria-live="polite">
        {generateLabel}
      </button>
      {error && <p className="prompt-error" role="alert">{error}</p>}

      {processedPrompt && (
        <div className="prompt-section">
          <label className="prompt-label">Processed prompt</label>
          <textarea className="prompt-textarea" value={processedPrompt} readOnly rows={4} />
        </div>
      )}

      <button className="prompt-btn preview-btn" onClick={handlePreview}
        disabled={!selectedArea || !currentLevel || isLoadingPreview || isBusy}>
        {isLoadingPreview ? 'Loading...' : 'Preview input image'}
      </button>

      {previewUrl && (
        <div className="prompt-section">
          <label className="prompt-label">Input image (sent to AI)</label>
          <img src={previewUrl} alt="Preview" className="preview-image" />
        </div>
      )}

      {showPresets && (
        <PresetGalleryDialog onSelect={applyPreset} onClose={() => setShowPresets(false)} />
      )}
    </div>
  );
}
