import { getDb } from "../db";
import type { Project, ProjectNode, ProjectNodeLink } from "../../types";

export const projectRepo = {
  async listProjects(): Promise<Project[]> {
    return getDb().projects.toArray();
  },
  async getProject(id: string): Promise<Project | undefined> {
    return getDb().projects.get(id);
  },
  async addProject(project: Project): Promise<void> {
    await getDb().projects.add(project);
  },
  async putProject(project: Project): Promise<void> {
    await getDb().projects.put(project);
  },
  async deleteProject(id: string): Promise<void> {
    await getDb().projects.delete(id);
  },

  async listNodes(projectId?: string): Promise<ProjectNode[]> {
    if (projectId) {
      return getDb().projectNodes.where("projectId").equals(projectId).toArray();
    }
    return getDb().projectNodes.toArray();
  },
  async getNode(id: string): Promise<ProjectNode | undefined> {
    return getDb().projectNodes.get(id);
  },
  async addNode(node: ProjectNode): Promise<void> {
    await getDb().projectNodes.add(node);
  },
  async putNode(node: ProjectNode): Promise<void> {
    await getDb().projectNodes.put(node);
  },
  async deleteNode(id: string): Promise<void> {
    await getDb().projectNodes.delete(id);
  },
  async deleteNodesByProject(projectId: string): Promise<void> {
    await getDb().projectNodes.where("projectId").equals(projectId).delete();
  },

  async listLinks(): Promise<ProjectNodeLink[]> {
    return getDb().projectNodeLinks.toArray();
  },
  async addLink(link: ProjectNodeLink): Promise<void> {
    await getDb().projectNodeLinks.add(link);
  },
  async putLink(link: ProjectNodeLink): Promise<void> {
    await getDb().projectNodeLinks.put(link);
  },
  async deleteLink(id: string): Promise<void> {
    await getDb().projectNodeLinks.delete(id);
  },
  async deleteLinksByNode(nodeId: string): Promise<void> {
    const links = await getDb().projectNodeLinks.toArray();
    const ids = links
      .filter((l) => l.sourceNodeId === nodeId || l.targetNodeId === nodeId)
      .map((l) => l.id);
    if (ids.length) await getDb().projectNodeLinks.bulkDelete(ids);
  },
};
