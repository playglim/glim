import { useRef, useState } from 'react';
import { useGenerationStore } from '../stores/generation.store.js';
import { useLevelStore } from '../stores/level.store.js';
import { useEditorStore } from '../stores/editor.store.js';
import { api } from '../api/client.js';
import { SKETCH_COLORS, OUTPUT_SIZES } from '@embers/shared';

export function PromptEditor() {
  const currentLevel = useLevelStore((s) => s.currentLevel);
  const updateCurrentLevel = useLevelStore((s) => s.updateCurrentLevel);
  const userDescription = useGenerationStore((s) => s.userDescription);
  const setUserDescription = useGenerationStore((s) => s.setUserDescription);
  const processedPrompt = useGenerationStore((s) => s.processedPrompt);
  const setProcessedPrompt = useGenerationStore((s) => s.setProcessedPrompt);
  const isProcessingPrompt = useGenerationStore((s) => s.isProcessingPrompt);
  const isGeneratingImage = useGenerationStore((s) => s.isGeneratingImage);
  const processPrompt = useGenerationStore((s) => s.processPrompt);
  const generateImage = useGenerationStore((s) => s.generateImage);
  const selectedArea = useEditorStore((s) => s.selectedArea);
  const colorMap = useGenerationStore((s) => s.colorMap);
  const setColorDescription = useGenerationStore((s) => s.setColorDescription);

  const styleDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleStyleChange = (value: string) => {
    if (!currentLevel) return;
    updateCurrentLevel({ stylePrompt: value });
    if (styleDebounceRef.current) clearTimeout(styleDebounceRef.current);
    styleDebounceRef.current = setTimeout(() => {
      api.updateLevel(currentLevel.id, { stylePrompt: value });
    }, 1000);
  };

  const handleProcessPrompt = async () => {
    if (!currentLevel) return;
    await processPrompt(currentLevel.stylePrompt ?? '', currentLevel.themePrompt ?? '');
  };

  const refreshTiles = useEditorStore((s) => s.refreshTiles);
  const exportSketch = useEditorStore((s) => s.exportSketch);
  const clearSketch = useEditorStore((s) => s.clearSketch);
  const outputSize = useGenerationStore((s) => s.outputSize);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [finalPromptPreview, setFinalPromptPreview] = useState<string | null>(null);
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

  const buildPrompt = () => {
    const colorLegend = Object.entries(colorMap)
      .filter(([, desc]) => desc.trim())
      .map(([hex, desc]) => `${hex} = ${desc}`)
      .join(', ');
    const base = processedPrompt
      ? processedPrompt
      : [currentLevel?.stylePrompt, userDescription].filter(Boolean).join('\n\n');
    return colorLegend
      ? `${base}\n\nSketch color meanings: ${colorLegend}`
      : base;
  };

  const handlePreviewPrompt = async () => {
    if (!selectedArea || !currentLevel) return;
    try {
      const { finalPrompt } = await api.previewFinalPrompt({
        levelId: currentLevel.id,
        x: selectedArea.x, y: selectedArea.y,
        width: Math.round(selectedArea.width), height: Math.round(selectedArea.height),
        prompt: buildPrompt(),
        outputSize: OUTPUT_SIZES[outputSize].geminiAspect,
      });
      setFinalPromptPreview(finalPrompt);
    } catch { /* ignore */ }
  };

  const handleGenerate = async () => {
    if (!selectedArea || !currentLevel) return;
    const sketchImage = await exportSketch();
    await generateImage({
      levelId: currentLevel.id,
      x: selectedArea.x, y: selectedArea.y,
      width: Math.round(selectedArea.width), height: Math.round(selectedArea.height),
      sketchImage,
      stylePrompt: currentLevel.stylePrompt ?? '',
    });
    clearSketch();
    refreshTiles();
  };

  if (!currentLevel) return null;

  return (
    <div className="prompt-editor">
      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#3b7ddd' }}>Style Prompt</label>
        <textarea className="prompt-textarea" value={currentLevel.stylePrompt ?? ''}
          onChange={(e) => handleStyleChange(e.target.value)}
          placeholder="Describe the visual style..." rows={6} />
      </div>

      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#06b6d4' }}>Your description</label>
        <textarea className="prompt-textarea" value={userDescription}
          onChange={(e) => setUserDescription(e.target.value)}
          placeholder="Describe what you want to generate..." rows={6} />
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

      <button className="prompt-btn process-btn" onClick={handleProcessPrompt}
        disabled={isProcessingPrompt || !userDescription || !selectedArea}>
        {isProcessingPrompt ? 'Processing...' : '⚡ Process prompt'}
      </button>

      {processedPrompt && (
        <div className="prompt-section">
          <label className="prompt-label" style={{ color: '#f59e0b' }}>Processed prompt</label>
          <textarea className="prompt-textarea" value={processedPrompt}
            onChange={(e) => setProcessedPrompt(e.target.value)} rows={4} />
        </div>
      )}

      <button className="prompt-btn" style={{ background: '#64748b', color: 'white' }} onClick={handlePreviewPrompt}
        disabled={!userDescription || !selectedArea || !currentLevel}>
        Preview final prompt
      </button>

      {finalPromptPreview && (
        <div className="prompt-section">
          <label className="prompt-label" style={{ color: '#64748b' }}>Final prompt (sent to AI)</label>
          <textarea className="prompt-textarea" value={finalPromptPreview} readOnly rows={10}
            style={{ color: '#8a96a3', fontSize: '10px' }} />
        </div>
      )}

      <button className="prompt-btn generate-btn" onClick={handleGenerate}
        disabled={!userDescription || !selectedArea || isGeneratingImage || !currentLevel}>
        {isGeneratingImage ? 'Generating...' : '🚀 Generate image'}
      </button>

      <button className="prompt-btn preview-btn" onClick={handlePreview}
        disabled={!selectedArea || !currentLevel || isLoadingPreview || isGeneratingImage}>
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
