import { collectionRepo } from "../infra/repositories/collectionRepo";
import { focusRepo } from "../infra/repositories/focusRepo";
import { momentRepo } from "../infra/repositories/momentRepo";
import { projectRepo } from "../infra/repositories/projectRepo";
import { taskRepo } from "../infra/repositories/taskRepo";
import { EVENT_RULE_TYPES, type DomainEvent } from "../domain/events";
import { AppError, toAppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import type {
  CollectibleTemplate,
  UnlockRule,
  UnlockSourceType,
  UserCollectible,
} from "../types";

export interface UnlockResult {
  collectible: UserCollectible;
  template: CollectibleTemplate;
  rule: UnlockRule;
  /** 解锁后的进度 / 目标 */
  progress: number;
  target: number;
}

export type UnlockedListener = (result: UnlockResult) => void;

function isConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: string }).name === "ConstraintError"
  );
}

/**
 * 收藏解锁服务。
 * - 不依赖任何 UI 或具体页面；业务 Service 只负责发布领域事件。
 * - 每次评估都回到数据库重新计算进度，天然支持幂等与并发。
 * - userCollectibles.templateId 上的唯一索引作为防止重复解锁的最后防线。
 */
export class UnlockService {
  private listeners = new Set<UnlockedListener>();

  subscribe(listener: UnlockedListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(result: UnlockResult): void {
    for (const listener of this.listeners) {
      try {
        listener(result);
      } catch {
        // 反馈订阅者异常不能影响业务
      }
    }
  }

  /** 接收领域事件：检查相关规则并创建获得记录 */
  async handleEvent(event: DomainEvent): Promise<UnlockResult[]> {
    const ruleTypes = EVENT_RULE_TYPES[event.type];
    if (!ruleTypes.length) return [];

    const unlocked: UnlockResult[] = [];
    for (const type of ruleTypes) {
      let rules: UnlockRule[];
      try {
        rules = await collectionRepo.listRulesByType(type);
      } catch (error) {
        throw new AppError("STORAGE_ERROR", "读取解锁规则失败", error);
      }
      rules.sort((a, b) => (a.targetValue ?? 1) - (b.targetValue ?? 1));

      for (const rule of rules) {
        if (!rule.enabled) continue;
        try {
          const result = await this.tryUnlock(rule, event);
          if (result) {
            unlocked.push(result);
            this.notify(result);
          }
        } catch (error) {
          if (isConstraintError(error)) continue; // 重复解锁被唯一索引拦截
          throw toAppError(error);
        }
      }
    }
    return unlocked;
  }

  private async tryUnlock(rule: UnlockRule, event: DomainEvent): Promise<UnlockResult | null> {
    const existing = await collectionRepo.getUserCollectibleByTemplate(rule.collectibleTemplateId);
    if (existing) return null;

    const template = await collectionRepo.getTemplate(rule.collectibleTemplateId);
    if (!template) return null;

    const target = rule.targetValue ?? 1;
    const progress = await this.computeProgress(rule);
    if (progress < target) return null;

    const source = this.resolveSource(rule, event);
    const collectible: UserCollectible = {
      id: createId("uc"),
      templateId: rule.collectibleTemplateId,
      obtainedAt: nowIso(),
      sourceType: source.sourceType,
      sourceId: source.sourceId,
      ruleId: rule.id,
      ...(event.type === "focus.completed" ? { focusSessionId: event.session.id } : {}),
    };
    await collectionRepo.addUserCollectible(collectible);
    return { collectible, template, rule, progress, target };
  }

  private resolveSource(
    _rule: UnlockRule,
    event: DomainEvent,
  ): { sourceType: UnlockSourceType; sourceId?: string } {
    switch (event.type) {
      case "task.completed":
      case "task.reopened":
      case "focus.completed":
        return { sourceType: "task", sourceId: event.task.id };
      case "moment.created":
        return { sourceType: "moment", sourceId: event.moment.id };
      case "project.node.explored":
        return { sourceType: "project", sourceId: event.node.projectId };
      case "project.archived":
        return { sourceType: "project", sourceId: event.project.id };
    }
  }

  /** 按规则实时计算当前进度 */
  async computeProgress(rule: UnlockRule): Promise<number> {
    const f = rule.filters ?? {};
    switch (rule.type) {
      case "task_completion_count":
      case "task_specific_completion_count": {
        // 修改1：进度只认真实走完倒计时的番茄钟专注会话（focusSessions），
        // 不再数「任务完成日志」——直接划掉任务不产生专注会话，刷不了进度。
        const [sessions, tasks] = await Promise.all([focusRepo.listSessions(), taskRepo.listTasks()]);
        const taskMap = new Map(tasks.map((t) => [t.id, t]));
        return sessions.filter((session) => {
          if (session.interrupted) return false; // 中途结束的专注不算完成，不能推进解锁
          const task = taskMap.get(session.taskId);
          if (!task) return false; // 自由专注（未绑定任务）不计入任务系规则
          if (f.taskId && task.id !== f.taskId) return false;
          if (f.category && task.category !== f.category) return false;
          if (f.keyword && !task.title.toLowerCase().includes(f.keyword.toLowerCase())) {
            return false;
          }
          return true;
        }).length;
      }
      case "moment_count": {
        const [moments, momentTags, tags] = await Promise.all([
          momentRepo.listMoments(),
          momentRepo.listMomentTags(),
          momentRepo.listTags(),
        ]);
        let allowedIds: Set<string> | null = null;
        if (f.tag) {
          const tagIds = new Set(tags.filter((t) => t.name === f.tag).map((t) => t.id));
          allowedIds = new Set(
            momentTags.filter((mt) => tagIds.has(mt.tagId)).map((mt) => mt.momentId),
          );
        }
        return moments.filter((m) => {
          if (allowedIds && !allowedIds.has(m.id)) return false;
          if (f.keyword) {
            const text = `${m.title ?? ""} ${m.content ?? ""}`.toLowerCase();
            if (!text.includes(f.keyword.toLowerCase())) return false;
          }
          return true;
        }).length;
      }
      case "project_node_count": {
        const nodes = await projectRepo.listNodes(f.projectId);
        return nodes.filter((n) => {
          if (n.status !== "explored") return false;
          if (f.type && n.type !== f.type) return false;
          return true;
        }).length;
      }
      case "project_archived": {
        const projects = await projectRepo.listProjects();
        return projects.filter((p) => {
          if (p.status !== "archived") return false;
          if (f.projectId && p.id !== f.projectId) return false;
          return true;
        }).length;
      }
      default:
        return 0;
    }
  }

  async getRuleProgress(ruleId: string): Promise<{ progress: number; target: number } | null> {
    const rule = await collectionRepo.getRule(ruleId);
    if (!rule) return null;
    const progress = await this.computeProgress(rule);
    return { progress, target: rule.targetValue ?? 1 };
  }

  /** 仅用于测试/调试：清空订阅 */
  clearListeners(): void {
    this.listeners.clear();
  }
}

export const unlockService = new UnlockService();
