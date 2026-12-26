import { getDb } from "../db";
import type {
  CollectibleTemplate,
  UnlockRule,
  UserCollectible,
} from "../../types";

export const collectionRepo = {
  async listTemplates(): Promise<CollectibleTemplate[]> {
    return getDb().collectibleTemplates.toArray();
  },
  async getTemplate(id: string): Promise<CollectibleTemplate | undefined> {
    return getDb().collectibleTemplates.get(id);
  },
  async putTemplate(template: CollectibleTemplate): Promise<void> {
    await getDb().collectibleTemplates.put(template);
  },

  async listRules(): Promise<UnlockRule[]> {
    return getDb().unlockRules.toArray();
  },
  async getRule(id: string): Promise<UnlockRule | undefined> {
    return getDb().unlockRules.get(id);
  },
  async putRule(rule: UnlockRule): Promise<void> {
    await getDb().unlockRules.put(rule);
  },
  async listRulesByType(type: UnlockRule["type"]): Promise<UnlockRule[]> {
    return getDb().unlockRules.where("type").equals(type).toArray();
  },

  async listUserCollectibles(): Promise<UserCollectible[]> {
    return getDb().userCollectibles.toArray();
  },
  async getUserCollectible(id: string): Promise<UserCollectible | undefined> {
    return getDb().userCollectibles.get(id);
  },
  async getUserCollectibleByTemplate(templateId: string): Promise<UserCollectible | undefined> {
    return getDb().userCollectibles.where("templateId").equals(templateId).first();
  },
  async addUserCollectible(item: UserCollectible): Promise<void> {
    await getDb().userCollectibles.add(item);
  },
  async putUserCollectible(item: UserCollectible): Promise<void> {
    await getDb().userCollectibles.put(item);
  },
  async deleteUserCollectible(id: string): Promise<void> {
    await getDb().userCollectibles.delete(id);
  },
  /** 修改1：按来源任务取全部收藏品（任务被重开/删除时标记 pending/earned 用） */
  async listUserCollectiblesByTask(taskId: string): Promise<UserCollectible[]> {
    const rows = await getDb().userCollectibles.where("sourceId").equals(taskId).toArray();
    return rows.filter((uc) => uc.sourceType === "task");
  },
  /** 修改1：批量更新收藏品验证状态（earned/pending），事务内逐条读改写 */
  async setUserCollectibleStatus(ids: string[], status: "earned" | "pending"): Promise<void> {
    if (!ids.length) return;
    const database = getDb();
    await database.transaction("rw", database.userCollectibles, async () => {
      for (const id of ids) {
        const uc = await database.userCollectibles.get(id);
        if (uc) await database.userCollectibles.put({ ...uc, status });
      }
    });
  },
};
