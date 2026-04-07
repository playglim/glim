import { useRef } from 'react';
import { useGenerationStore } from '../stores/generation.store.js';
import { useProjectStore } from '../stores/project.store.js';
import { useEditorStore } from '../stores/editor.store.js';
import { api } from '../api/client.js';

export function PromptEditor() {
  const currentProject = useProjectStore((s) => s.currentProject);
  const currentLevel = useProjectStore((s) => s.currentLevel);
  const updateCurrentProject = useProjectStore((s) => s.updateCurrentProject);
  const userDescription = useGenerationStore((s) => s.userDescription);
  const setUserDescription = useGenerationStore((s) => s.setUserDescription);
  const processedPrompt = useGenerationStore((s) => s.processedPrompt);
  const setProcessedPrompt = useGenerationStore((s) => s.setProcessedPrompt);
  const isProcessingPrompt = useGenerationStore((s) => s.isProcessingPrompt);
  const isGeneratingImage = useGenerationStore((s) => s.isGeneratingImage);
  const processPrompt = useGenerationStore((s) => s.processPrompt);
  const generateImage = useGenerationStore((s) => s.generateImage);
  const selectedArea = useEditorStore((s) => s.selectedArea);

  const styleDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleStyleChange = (value: string) => {
    if (!currentProject) return;
    updateCurrentProject({ stylePrompt: value });
    if (styleDebounceRef.current) clearTimeout(styleDebounceRef.current);
    styleDebounceRef.current = setTimeout(() => {
      api.updateProject(currentProject.id, { stylePrompt: value });
    }, 1000);
  };

  const handleProcessPrompt = async () => {
    if (!currentProject) return;
    await processPrompt(currentProject.stylePrompt, {});
  };

  const handleGenerate = async () => {
    if (!selectedArea || !currentLevel) return;
    await generateImage({
      levelId: currentLevel.id,
      x: selectedArea.x, y: selectedArea.y,
      width: Math.round(selectedArea.width), height: Math.round(selectedArea.height),
    });
  };

  if (!currentProject) return null;

  return (
    <div className="prompt-editor">
      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#3b7ddd' }}>Style Prompt</label>
        <textarea className="prompt-textarea" value={currentProject.stylePrompt ?? ''}
          onChange={(e) => handleStyleChange(e.target.value)}
          placeholder="Describe the visual style..." rows={3} />
      </div>

      <div className="prompt-section">
        <label className="prompt-label" style={{ color: '#06b6d4' }}>Your description</label>
        <textarea className="prompt-textarea" value={userDescription}
          onChange={(e) => setUserDescription(e.target.value)}
          placeholder="Describe what you want to generate..." rows={3} />
      </div>

      <button className="prompt-btn process-btn" onClick={handleProcessPrompt}
        disabled={isProcessingPrompt || !userDescription}>
        {isProcessingPrompt ? 'Processing...' : '⚡ Process Prompt (AI)'}
      </button>

      {processedPrompt && (
        <div className="prompt-section">
          <label className="prompt-label" style={{ color: '#f59e0b' }}>Processed prompt</label>
          <textarea className="prompt-textarea" value={processedPrompt}
            onChange={(e) => setProcessedPrompt(e.target.value)} rows={4} />
        </div>
      )}

      <button className="prompt-btn generate-btn" onClick={handleGenerate}
        disabled={!processedPrompt || !selectedArea || isGeneratingImage || !currentLevel}>
        {isGeneratingImage ? 'Generating...' : '🚀 Generate Image'}
      </button>

      {!selectedArea && <p className="prompt-hint">Select an area on the canvas first (⬒ tool)</p>}
    </div>
  );
}
