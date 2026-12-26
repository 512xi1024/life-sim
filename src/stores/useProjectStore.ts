import { create } from "zustand";
import { errorMessage } from "../domain/errors";
import {
  projectService,
  type CreateNodeInput,
  type CreateProjectInput,
  type UpdateNodeInput,
  type UpdateProjectInput,
} from "../services/projectService";
import type { Project, ProjectNode, ProjectNodeLink } from "../types";

interface ProjectState {
  projects: Project[];
  currentProject: Project | null;
  nodes: ProjectNode[];
  links: ProjectNodeLink[];
  loading: boolean;
  detailLoading: boolean;
  error: string | null;
  loadProjects: () => Promise<void>;
  loadProject: (id: string) => Promise<void>;
  clearCurrent: () => void;
  createProject: (input: CreateProjectInput) => Promise<Project>;
  updateProject: (id: string, input: UpdateProjectInput) => Promise<void>;
  pauseProject: (id: string) => Promise<void>;
  archiveProject: (id: string) => Promise<void>;
  reopenProject: (id: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  createNode: (input: CreateNodeInput) => Promise<ProjectNode>;
  updateNode: (id: string, input: UpdateNodeInput) => Promise<void>;
  deleteNode: (id: string) => Promise<void>;
  linkNodes: (sourceId: string, targetId: string) => Promise<void>;
  unlinkNodes: (linkId: string) => Promise<void>;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  currentProject: null,
  nodes: [],
  links: [],
  loading: false,
  detailLoading: false,
  error: null,

  loadProjects: async () => {
    set({ loading: true, error: null });
    try {
      const projects = await projectService.getProjects();
      set({ projects, loading: false });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
    }
  },

  loadProject: async (id) => {
    set({ detailLoading: true, error: null });
    try {
      const [project, nodes, links] = await Promise.all([
        projectService.getProject(id),
        projectService.getNodes(id),
        projectService.getLinks(),
      ]);
      if (!project) {
        set({ currentProject: null, nodes: [], links: [], detailLoading: false });
        return;
      }
      const nodeIds = new Set(nodes.map((n) => n.id));
      set({
        currentProject: project,
        nodes,
        links: links.filter((l) => nodeIds.has(l.sourceNodeId) && nodeIds.has(l.targetNodeId)),
        detailLoading: false,
        error: null,
      });
    } catch (error) {
      set({ detailLoading: false, error: errorMessage(error) });
    }
  },

  clearCurrent: () => set({ currentProject: null, nodes: [], links: [] }),

  createProject: async (input) => {
    const project = await projectService.createProject(input);
    await get().loadProjects();
    return project;
  },

  updateProject: async (id, input) => {
    await projectService.updateProject(id, input);
    await get().loadProjects();
    if (get().currentProject?.id === id) await get().loadProject(id);
  },

  pauseProject: async (id) => {
    await projectService.pauseProject(id);
    await get().loadProjects();
    if (get().currentProject?.id === id) await get().loadProject(id);
  },

  archiveProject: async (id) => {
    await projectService.archiveProject(id);
    await get().loadProjects();
    if (get().currentProject?.id === id) await get().loadProject(id);
  },

  reopenProject: async (id) => {
    await projectService.reopenProject(id);
    await get().loadProjects();
    if (get().currentProject?.id === id) await get().loadProject(id);
  },

  deleteProject: async (id) => {
    await projectService.deleteProject(id);
    if (get().currentProject?.id === id) set({ currentProject: null, nodes: [], links: [] });
    await get().loadProjects();
  },

  createNode: async (input) => {
    const node = await projectService.createNode(input);
    set((state) => ({ nodes: [...state.nodes, node] }));
    return node;
  },

  updateNode: async (id, input) => {
    const updated = await projectService.updateNode(id, input);
    set((state) => ({
      nodes: state.nodes.map((n) => (n.id === id ? updated : n)),
    }));
  },

  deleteNode: async (id) => {
    await projectService.deleteNode(id);
    set((state) => ({
      nodes: state.nodes.filter((n) => n.id !== id),
      links: state.links.filter((l) => l.sourceNodeId !== id && l.targetNodeId !== id),
    }));
  },

  linkNodes: async (sourceId, targetId) => {
    const link = await projectService.linkNodes(sourceId, targetId);
    set((state) => ({ links: [...state.links, link] }));
  },

  unlinkNodes: async (linkId) => {
    await projectService.unlinkNodes(linkId);
    set((state) => ({ links: state.links.filter((l) => l.id !== linkId) }));
  },
}));
