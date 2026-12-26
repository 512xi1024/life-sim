import { AppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import { collectionRepo } from "../infra/repositories/collectionRepo";
import { taskRepo } from "../infra/repositories/taskRepo";
import { projectRepo } from "../infra/repositories/projectRepo";
import { momentRepo } from "../infra/repositories/momentRepo";
import { getDb } from "../infra/db";
import type {
  CollectibleCategory,
  CollectibleTemplate,
  UnlockRule,
  UnlockSourceType,
  UserCollectible,
} from "../types";
import { roomService } from "./roomService";

export interface UnlockSource {
  sourceType: UnlockSourceType;
  sourceId?: string;
  /** 修改1：专注会话 id（番茄钟真实完成时写入，用于溯源） */
  focusSessionId?: string;
}

export interface CollectibleSourceInfo {
  type: UnlockSourceType | "none";
  label: string;
  /** 可跳转查看的来源页面 */
  route?: string;
  /** 来源记录已被删除 */
  missing?: boolean;
}

export interface CollectibleDetail {
  template: CollectibleTemplate;
  owned?: UserCollectible;
  rule?: UnlockRule;
  source?: CollectibleSourceInfo;
}

const CATEGORY_ORDER: CollectibleCategory[] = ["daily", "interest", "memory", "friendship", "special", "furniture"];

async function resolveSourceInfo(owned: UserCollectible): Promise<CollectibleSourceInfo> {
  switch (owned.sourceType) {
    case "task": {
      const task = owned.sourceId ? await taskRepo.getTask(owned.sourceId) : undefined;
      if (!task) return { type: "task", label: "任务完成奖励", route: "/daily", missing: true };
      return { type: "task", label: `完成任务「${task.title}」`, route: "/daily" };
    }
    case "moment": {
      const moment = owned.sourceId ? await momentRepo.getMoment(owned.sourceId) : undefined;
      if (!moment) return { type: "moment", label: "生活瞬间记录", route: "/moments", missing: true };
      const title = moment.title || (moment.content ?? "").slice(0, 16) || "一条生活瞬间";
      return { type: "moment", label: `记录生活瞬间「${title}」`, route: `/moments/${moment.id}` };
    }
    case "project": {
      const project = owned.sourceId ? await projectRepo.getProject(owned.sourceId) : undefined;
      if (!project) return { type: "project", label: "长期项目探索", route: "/projects", missing: true };
      return { type: "project", label: `项目「${project.title}」`, route: `/projects/${project.id}` };
    }
    case "manual":
    default:
      return { type: "manual", label: "手动获得或好友赠送" };
  }
}

export const collectionService = {
  async getTemplates(): Promise<CollectibleTemplate[]> {
    const templates = await collectionRepo.listTemplates();
    return templates.sort((a, b) => {
      const diff = CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name, "zh-CN");
    });
  },

  async getUserCollectibles(): Promise<UserCollectible[]> {
    const rows = await collectionRepo.listUserCollectibles();
    return rows.sort((a, b) => b.obtainedAt.localeCompare(a.obtainedAt));
  },

  async getRules(): Promise<UnlockRule[]> {
    return collectionRepo.listRules();
  },

  async getCollectibleDetail(templateId: string): Promise<CollectibleDetail | null> {
    const template = await collectionRepo.getTemplate(templateId);
    if (!template) return null;
    const owned = await collectionRepo.getUserCollectibleByTemplate(templateId);
    const ruleId = template.unlockRuleId;
    const rule = ruleId ? await collectionRepo.getRule(ruleId) : undefined;
    const source = owned ? await resolveSourceInfo(owned) : undefined;
    return { template, owned, rule, source };
  },

  /** 手动获得（例如好友赠送 / 无解锁规则的纪念品）。已拥有时明确报错 */
  async obtainCollectible(templateId: string, source?: UnlockSource): Promise<UserCollectible> {
    const template = await collectionRepo.getTemplate(templateId);
    if (!template) throw new AppError("NOT_FOUND", "收藏品模板不存在");
    const existing = await collectionRepo.getUserCollectibleByTemplate(templateId);
    if (existing) throw new AppError("ALREADY_UNLOCKED", `你已经拥有「${template.name}」了`);
    const record: UserCollectible = {
      id: createId("uc"),
      templateId,
      obtainedAt: nowIso(),
      sourceType: source?.sourceType ?? "manual",
      sourceId: source?.sourceId,
      ...(source?.focusSessionId ? { focusSessionId: source.focusSessionId } : {}),
    };
    try {
      await collectionRepo.addUserCollectible(record);
    } catch (error) {
      if (typeof error === "object" && error && "name" in error && (error as { name: string }).name === "ConstraintError") {
        throw new AppError("ALREADY_UNLOCKED", `你已经拥有「${template.name}」了`);
      }
      throw new AppError("STORAGE_ERROR", "保存收藏记录失败", error);
    }
    return record;
  },

  async updatePersonalStory(id: string, story: string): Promise<void> {
    if (story.length > 1000) {
      throw new AppError("VALIDATION_ERROR", "个人故事不能超过 1000 个字符");
    }
    const owned = await collectionRepo.getUserCollectible(id);
    if (!owned) throw new AppError("NOT_FOUND", "还没有获得这件收藏品");
    await collectionRepo.putUserCollectible({ ...owned, personalStory: story });
  },

  /** 从图鉴移除一条已获得记录（同时从房间收回）。收藏品模板不受影响 */
  async deleteCollectibleRecord(id: string): Promise<void> {
    const owned = await collectionRepo.getUserCollectible(id);
    if (!owned) throw new AppError("NOT_FOUND", "收藏记录不存在");
    const database = getDb();
    await database.transaction("rw", [database.userCollectibles, database.roomItems], async () => {
      await roomService.removeItemByCollectible(id);
      await collectionRepo.deleteUserCollectible(id);
    });
  },

  /**
   * 修改1：任务被重新打开/删除后，把该任务获得的收藏品标记为「待验证」。
   * 不删除、不惩罚——只在图鉴页加待验证提示；用番茄钟重新专注该任务即可恢复。
   */
  async markTaskCollectiblesPending(taskId: string): Promise<number> {
    const rows = await collectionRepo.listUserCollectiblesByTask(taskId);
    const targets = rows.filter((uc) => uc.status !== "pending");
    if (targets.length) {
      await collectionRepo.setUserCollectibleStatus(targets.map((uc) => uc.id), "pending");
    }
    return targets.length;
  },

  /** 修改1：重新用番茄钟专注该任务后，把其「待验证」收藏品恢复为已验证 */
  async markTaskCollectiblesEarned(taskId: string): Promise<number> {
    const rows = await collectionRepo.listUserCollectiblesByTask(taskId);
    const targets = rows.filter((uc) => uc.status === "pending");
    if (targets.length) {
      await collectionRepo.setUserCollectibleStatus(targets.map((uc) => uc.id), "earned");
    }
    return targets.length;
  },

  async placeCollectible(id: string, slotId: string): Promise<void> {
    await roomService.placeItem({ slotId, collectibleId: id });
  },

  async removeCollectible(id: string): Promise<void> {
    await roomService.removeItemByCollectible(id);
  },
};
