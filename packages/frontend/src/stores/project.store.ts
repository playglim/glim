import { create } from 'zustand';
import { api } from '../api/client.js';

interface ProjectState {
  projects: any[];
  currentProject: any | null;
  levels: any[];
  currentLevel: any | null;

  loadProjects: () => Promise<void>;
  selectProject: (project: any) => Promise<void>;
  createProject: (name: string, stylePrompt: string) => Promise<void>;
  updateCurrentProject: (data: Partial<any>) => void;
  selectLevel: (level: any) => void;
  createLevel: (name: string) => Promise<void>;
}

export const useProjectStore = create<ProjectState>()((set, get) => ({
  projects: [], currentProject: null, levels: [], currentLevel: null,

  loadProjects: async () => {
    const projects = await api.listProjects();
    set({ projects });
  },
  selectProject: async (project) => {
    set({ currentProject: project, currentLevel: null });
    const levels = await api.listLevels(project.id);
    set({ levels });
  },
  createProject: async (name, stylePrompt) => {
    const project = await api.createProject({ name, stylePrompt });
    set((state) => ({ projects: [project, ...state.projects], currentProject: project, levels: [] }));
  },
  updateCurrentProject: (data) => {
    set((state) => ({
      currentProject: state.currentProject ? { ...state.currentProject, ...data } : null,
    }));
  },
  selectLevel: (level) => set({ currentLevel: level }),
  createLevel: async (name) => {
    const { currentProject } = get();
    if (!currentProject) return;
    const level = await api.createLevel(currentProject.id, { name });
    set((state) => ({ levels: [level, ...state.levels], currentLevel: level }));
  },
}));
