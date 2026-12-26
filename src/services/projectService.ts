import {
  createNodeSchema,
  createProjectSchema,
  parseWithSchema,
  updateNodeSchema,
  updateProjectSchema,
} from "../domain/schemas";
import { AppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import { getDb } from "../infra/db";
import { projectRepo } from "../infra/repositories/projectRepo";
import { taskRepo } from "../infra/repositories/taskRepo";
import type {
  Project,
  ProjectNode,
  ProjectNodeLink,
  ProjectNodeType,
  ProjectStatus,
} from "../types";
import { unlockService } from "./unlockService";
import { rewardService } from "./rewardService";

export interface CreateProjectInput {
  title: string;
  description?: string;
  cover?: string;
  themeColor?: string;
  rewardSetId?: string;
}

export type UpdateProjectInput = Partial<CreateProjectInput>;

export interface CreateNodeInput {
  projectId: string;
  title: string;
  content?: string;
  type: ProjectNodeType;
  positionX: number;
  positionY: number;
}

export interface UpdateNodeInput {
  title?: string;
  content?: string;
  type?: ProjectNodeType;
  status?: ProjectNode["status"];
  positionX?: number;
  positionY?: number;
}

function wrapStorage(error: unknown, message: string): never {
  if (error instanceof AppError) throw error;
  throw new AppError("STORAGE_ERROR", message, error);
}

async function changeProjectStatus(
  id: string,
  next: ProjectStatus,
  allowedFrom: ProjectStatus[],
  actionLabel: string,
): Promise<Project> {
  const existing = await projectRepo.getProject(id);
  if (!existing) throw new AppError("NOT_FOUND", "项目不存在或已被删除");
  if (existing.status === next) return existing;
  if (!allowedFrom.includes(existing.status)) {
    throw new AppError("CONFLICT", `当前状态无法${actionLabel}，请先重新开启项目`);
  }
  const updated: Project = { ...existing, status: next, updatedAt: nowIso() };
  try {
    await projectRepo.putProject(updated);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("STORAGE_ERROR", `${actionLabel}失败`, error);
  }
  return updated;
}

export const projectService = {
  async getProjects(): Promise<Project[]> {
    const projects = await projectRepo.listProjects();
    return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  },

  async getProject(id: string): Promise<Project | null> {
    return (await projectRepo.getProject(id)) ?? null;
  },

  async createProject(data: CreateProjectInput): Promise<Project> {
    const input = parseWithSchema(createProjectSchema, data);
    const now = nowIso();
    const project: Project = {
      id: createId("proj"),
      title: input.title,
      description: input.description ?? "",
      cover: input.cover ?? "hill",
      themeColor: input.themeColor ?? "#A8B99D",
      rewardSetId: input.rewardSetId || undefined,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };
    try {
      await projectRepo.addProject(project);
    } catch (error) {
      wrapStorage(error, "创建项目失败");
    }
    return project;
  },

  async updateProject(id: string, data: UpdateProjectInput): Promise<Project> {
    const patch = parseWithSchema(updateProjectSchema, data);
    const existing = await projectRepo.getProject(id);
    if (!existing) throw new AppError("NOT_FOUND", "项目不存在或已被删除");
    const updated: Project = {
      ...existing,
      title: patch.title ?? existing.title,
      description: patch.description ?? existing.description,
      cover: patch.cover ?? existing.cover,
      themeColor: patch.themeColor ?? existing.themeColor,
      // 允许显式清空（空字符串）：传了字段就按新值处理
      rewardSetId:
        "rewardSetId" in patch
          ? patch.rewardSetId || undefined
          : existing.rewardSetId,
      updatedAt: nowIso(),
    };
    try {
      await projectRepo.putProject(updated);
    } catch (error) {
      wrapStorage(error, "更新项目失败");
    }
    return updated;
  },

  async pauseProject(id: string): Promise<void> {
    await changeProjectStatus(id, "paused", ["active"], "暂停");
  },

  async reopenProject(id: string): Promise<void> {
    await changeProjectStatus(id, "active", ["paused", "archived"], "重新开启");
  },

  /** 归档项目：触发 project.archived 事件（解锁规则用） */
  async archiveProject(id: string): Promise<void> {
    const updated = await changeProjectStatus(id, "archived", ["active", "paused"], "归档");
    await unlockService.handleEvent({ type: "project.archived", project: updated });
  },

  async deleteProject(id: string): Promise<void> {
    const existing = await projectRepo.getProject(id);
    if (!existing) throw new AppError("NOT_FOUND", "项目不存在或已被删除");
    const database = getDb();
    try {
      await database.transaction(
        "rw",
        [
          database.projects,
          database.projectNodes,
          database.projectNodeLinks,
          database.tasks,
          database.taskTemplates,
          database.momentProjects,
        ],
        async () => {
          const nodes = await projectRepo.listNodes(id);
          const nodeIds = new Set(nodes.map((n) => n.id));
          const links = await projectRepo.listLinks();
          const linkIds = links
            .filter((l) => nodeIds.has(l.sourceNodeId) || nodeIds.has(l.targetNodeId))
            .map((l) => l.id);
          if (linkIds.length) await database.projectNodeLinks.bulkDelete(linkIds);
          await projectRepo.deleteNodesByProject(id);

          // 任务保留，仅清空项目关联
          const tasks = await taskRepo.listTasks();
          for (const task of tasks) {
            if (task.projectId === id) {
              await taskRepo.putTask({ ...task, projectId: undefined, updatedAt: nowIso() });
            }
          }
          const templates = await taskRepo.listTemplates();
          for (const template of templates) {
            if (template.projectId === id) {
              await taskRepo.putTemplate({ ...template, projectId: undefined, updatedAt: nowIso() });
            }
          }
          // 生活瞬间保留，仅移除关联
          await database.momentProjects.where("projectId").equals(id).delete();
          await projectRepo.deleteProject(id);
        },
      );
    } catch (error) {
      wrapStorage(error, "删除项目失败");
    }
  },

  async getNodes(projectId: string): Promise<ProjectNode[]> {
    return projectRepo.listNodes(projectId);
  },

  async getNode(id: string): Promise<ProjectNode | null> {
    return (await projectRepo.getNode(id)) ?? null;
  },

  async getLinks(): Promise<ProjectNodeLink[]> {
    return projectRepo.listLinks();
  },

  async createNode(data: CreateNodeInput): Promise<ProjectNode> {
    const input = parseWithSchema(createNodeSchema, data);
    const project = await projectRepo.getProject(input.projectId);
    if (!project) throw new AppError("NOT_FOUND", "所属项目不存在");
    const now = nowIso();
    const node: ProjectNode = {
      id: createId("node"),
      projectId: input.projectId,
      title: input.title,
      content: input.content,
      type: input.type,
      status: "unexplored",
      positionX: input.positionX,
      positionY: input.positionY,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await projectRepo.addNode(node);
      await projectRepo.putProject({ ...project, updatedAt: now });
    } catch (error) {
      wrapStorage(error, "创建节点失败");
    }
    return node;
  },

  /** 更新节点；状态从 unexplored → explored 时发布事件触发解锁检查 */
  async updateNode(id: string, data: UpdateNodeInput): Promise<ProjectNode> {
    const patch = parseWithSchema(updateNodeSchema, data);
    const existing = await projectRepo.getNode(id);
    if (!existing) throw new AppError("NOT_FOUND", "节点不存在或已被删除");
    const updated: ProjectNode = {
      ...existing,
      title: patch.title ?? existing.title,
      content:
        patch.content !== undefined ? patch.content || undefined : existing.content,
      type: patch.type ?? existing.type,
      status: patch.status ?? existing.status,
      positionX: patch.positionX ?? existing.positionX,
      positionY: patch.positionY ?? existing.positionY,
      updatedAt: nowIso(),
    };
    try {
      await projectRepo.putNode(updated);
    } catch (error) {
      wrapStorage(error, "更新节点失败");
    }
    if (existing.status === "unexplored" && updated.status === "explored") {
      await unlockService.handleEvent({ type: "project.node.explored", node: updated });
      const project = await projectRepo.getProject(updated.projectId);
      if (project) {
        // 长期项目的套装奖励：点亮节点必定发放下一件尚未拥有的收藏品
        await rewardService.grantProjectReward(project);
        // 项目通关奖励：全部节点点亮时必定掉落高品质未拥有收藏品（套装方向优先，最多 5 件）
        const nodes = await projectRepo.listNodes(updated.projectId);
        const allExplored = nodes.length > 0 && nodes.every((n) => n.status === "explored");
        if (allExplored) await rewardService.grantProjectCompletionReward(project);
      }
    }
    return updated;
  },

  async deleteNode(id: string): Promise<void> {
    const existing = await projectRepo.getNode(id);
    if (!existing) throw new AppError("NOT_FOUND", "节点不存在或已被删除");
    const database = getDb();
    try {
      await database.transaction(
        "rw",
        [database.projectNodes, database.projectNodeLinks],
        async () => {
          await database.projectNodeLinks
            .filter((l) => l.sourceNodeId === id || l.targetNodeId === id)
            .delete();
          await projectRepo.deleteNode(id);
        },
      );
    } catch (error) {
      wrapStorage(error, "删除节点失败");
    }
  },

  async linkNodes(sourceNodeId: string, targetNodeId: string): Promise<ProjectNodeLink> {
    if (sourceNodeId === targetNodeId) {
      throw new AppError("VALIDATION_ERROR", "不能把节点连接到它自己");
    }
    const [source, target] = await Promise.all([
      projectRepo.getNode(sourceNodeId),
      projectRepo.getNode(targetNodeId),
    ]);
    if (!source || !target) throw new AppError("NOT_FOUND", "节点不存在或已被删除");
    if (source.projectId !== target.projectId) {
      throw new AppError("VALIDATION_ERROR", "只能连接同一个项目内的节点");
    }
    const links = await projectRepo.listLinks();
    const duplicated = links.some(
      (l) =>
        (l.sourceNodeId === sourceNodeId && l.targetNodeId === targetNodeId) ||
        (l.sourceNodeId === targetNodeId && l.targetNodeId === sourceNodeId),
    );
    if (duplicated) throw new AppError("CONFLICT", "这两个节点已经连接过了");
    const link: ProjectNodeLink = {
      id: createId("link"),
      sourceNodeId,
      targetNodeId,
    };
    try {
      await projectRepo.addLink(link);
    } catch (error) {
      wrapStorage(error, "连接节点失败");
    }
    return link;
  },

  async unlinkNodes(linkId: string): Promise<void> {
    const links = await projectRepo.listLinks();
    if (!links.some((l) => l.id === linkId)) {
      throw new AppError("NOT_FOUND", "连接不存在或已被删除");
    }
    try {
      await projectRepo.deleteLink(linkId);
    } catch (error) {
      wrapStorage(error, "断开节点连接失败");
    }
  },
};
