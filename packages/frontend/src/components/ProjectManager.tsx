import { useEffect, useState } from 'react';
import { useProjectStore } from '../stores/project.store.js';

export function ProjectManager() {
  const projects = useProjectStore((s) => s.projects);
  const currentProject = useProjectStore((s) => s.currentProject);
  const levels = useProjectStore((s) => s.levels);
  const currentLevel = useProjectStore((s) => s.currentLevel);
  const loadProjects = useProjectStore((s) => s.loadProjects);
  const selectProject = useProjectStore((s) => s.selectProject);
  const createProject = useProjectStore((s) => s.createProject);
  const selectLevel = useProjectStore((s) => s.selectLevel);
  const createLevel = useProjectStore((s) => s.createLevel);

  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectStyle, setNewProjectStyle] = useState('');
  const [isCreatingProject, setIsCreatingProject] = useState(false);

  const [showNewLevel, setShowNewLevel] = useState(false);
  const [newLevelName, setNewLevelName] = useState('');
  const [isCreatingLevel, setIsCreatingLevel] = useState(false);

  useEffect(() => {
    loadProjects();
  }, []);

  const handleCreateProject = async () => {
    if (!newProjectName.trim()) return;
    setIsCreatingProject(true);
    try {
      await createProject(newProjectName.trim(), newProjectStyle.trim());
      setNewProjectName('');
      setNewProjectStyle('');
      setShowNewProject(false);
    } finally {
      setIsCreatingProject(false);
    }
  };

  const handleCreateLevel = async () => {
    if (!newLevelName.trim()) return;
    setIsCreatingLevel(true);
    try {
      await createLevel(newLevelName.trim());
      setNewLevelName('');
      setShowNewLevel(false);
    } finally {
      setIsCreatingLevel(false);
    }
  };

  return (
    <div className="project-manager">
      {/* Project row */}
      <div className="pm-row">
        <span className="pm-label">Project:</span>
        {projects.length > 0 ? (
          <select
            className="pm-select"
            value={currentProject?.id ?? ''}
            onChange={(e) => {
              const p = projects.find((p) => p.id === e.target.value);
              if (p) selectProject(p);
            }}
          >
            {!currentProject && <option value="">— select —</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        ) : (
          <span className="pm-empty">No projects</span>
        )}
        <button className="pm-new-btn" onClick={() => setShowNewProject((v) => !v)}>
          {showNewProject ? 'Cancel' : '+ New'}
        </button>
      </div>

      {showNewProject && (
        <div className="pm-inline-form">
          <input
            className="pm-input"
            placeholder="Project name"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreateProject()}
          />
          <input
            className="pm-input"
            placeholder="Style prompt (optional)"
            value={newProjectStyle}
            onChange={(e) => setNewProjectStyle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreateProject()}
          />
          <button
            className="pm-create-btn"
            onClick={handleCreateProject}
            disabled={isCreatingProject || !newProjectName.trim()}
          >
            {isCreatingProject ? 'Creating...' : 'Create Project'}
          </button>
        </div>
      )}

      {/* Level row */}
      <div className="pm-row">
        <span className="pm-label">Level:</span>
        {currentProject ? (
          levels.length > 0 ? (
            <select
              className="pm-select"
              value={currentLevel?.id ?? ''}
              onChange={(e) => {
                const l = levels.find((l) => l.id === e.target.value);
                if (l) selectLevel(l);
              }}
            >
              {!currentLevel && <option value="">— select —</option>}
              {levels.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          ) : (
            <span className="pm-empty">No levels</span>
          )
        ) : (
          <span className="pm-empty">Select a project first</span>
        )}
        {currentProject && (
          <button className="pm-new-btn" onClick={() => setShowNewLevel((v) => !v)}>
            {showNewLevel ? 'Cancel' : '+ New'}
          </button>
        )}
      </div>

      {showNewLevel && currentProject && (
        <div className="pm-inline-form">
          <input
            className="pm-input"
            placeholder="Level name"
            value={newLevelName}
            onChange={(e) => setNewLevelName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreateLevel()}
          />
          <button
            className="pm-create-btn"
            onClick={handleCreateLevel}
            disabled={isCreatingLevel || !newLevelName.trim()}
          >
            {isCreatingLevel ? 'Creating...' : 'Create Level'}
          </button>
        </div>
      )}
    </div>
  );
}
