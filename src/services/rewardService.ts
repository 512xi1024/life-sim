import { getRewardSet, REWARD_SETS } from "../domain/rewardSets";
import { AppError } from "../domain/errors";
import { collectionService } from "./collectionService";
import type { CollectibleTemplate, Project, RewardSet, Task, UserCollectible } from "../types";

export interface RewardEvent {
  set: RewardSet;
  template: CollectibleTemplate;
  /** 重复抽到已拥有的收藏品时为 null */
  obtained: UserCollectible | null;
  duplicate: boolean;
  /** 套装是否在此枚之后集齐 */
  complete: boolean;
}

export type RewardListener = (event: RewardEvent) => void;

export interface ProjectCompletionEvent {
  project: Project;
  /** 本次发放的高品质收藏品（最多 5 件；池已空时为空数组） */
  templates: CollectibleTemplate[];
}

export type ProjectCompletionListener = (event: ProjectCompletionEvent) => void;

/* --------------------- 修改1：时长 → 稀有度 隐藏概率权重 --------------------- */

/** 各稀有度基础权重：越稀有基础概率越低 */
const RARITY_BASE_WEIGHT: Record<string, number> = {
  normal: 1,
  precious: 0.6,
  limited: 0.32,
  commemorative: 0.16,
};

/**
 * 稀有度归一化：seedData 存中文（普通/珍贵/限定/纪念），内部权重逻辑用英文键。
 * 兼容中英文写法，未知/缺失回退 normal。
 */
function rarityKey(rarity: string | undefined): string {
  switch (rarity) {
    case "普通":
    case "normal":
      return "normal";
    case "珍贵":
    case "precious":
      return "precious";
    case "限定":
    case "limited":
      return "limited";
    case "纪念":
    case "commemorative":
      return "commemorative";
    default:
      return "normal";
  }
}

/**
 * 「专注越久越容易出好东西」：时长提升高稀有度权重、压低普通权重。
 * 25 分钟 = 中性基线（t=0）；50 分钟及以上让 precious/limited/commemorative 更容易出现。
 * t 夹在 [-0.5, 2] 防止极端时长下权重失衡。
 */
function durationBoost(rarity: string, minutes: number): number {
  const t = Math.max(-0.5, Math.min(2, (minutes - 25) / 25));
  switch (rarity) {
    case "normal":
      return Math.max(0.4, 1 - 0.25 * t);
    case "precious":
      return Math.max(0.6, 1 + 0.4 * t);
    case "limited":
      return Math.max(0.5, 1 + 0.7 * t);
    case "commemorative":
      return Math.max(0.4, 1 + 0.9 * t);
    default:
      return 1;
  }
}

/**
 * 按专注时长加权随机抽取模板。纯函数，random 可注入（便于测试）。
 * 25 分钟时基线权重生效；时长越长，高稀有度占比越高。不引入任何可见数值系统。
 */
export function pickRewardTemplate(
  templates: CollectibleTemplate[],
  durationMs: number,
  random: () => number = Math.random,
): CollectibleTemplate {
  const minutes = durationMs / 60000;
  const weights = templates.map((t) => {
    const rarity = rarityKey(t.rarity);
    return (RARITY_BASE_WEIGHT[rarity] ?? 1) * durationBoost(rarity, minutes);
  });
  const total = weights.reduce((sum, w) => sum + w, 0);
  let roll = random() * total;
  for (let i = 0; i < templates.length; i += 1) {
    roll -= weights[i]!;
    if (roll <= 0) return templates[i]!;
  }
  return templates[templates.length - 1]!;
}

export interface RewardSetProgress {
  set: RewardSet;
  total: number;
  owned: number;
  /** 下一枚待发放的收藏品；集齐后为 null */
  next: CollectibleTemplate | null;
}

class RewardService {
  private listeners = new Set<RewardListener>();
  private completionListeners = new Set<ProjectCompletionListener>();

  subscribe(listener: RewardListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeCompletion(listener: ProjectCompletionListener): () => void {
    this.completionListeners.add(listener);
    return () => {
      this.completionListeners.delete(listener);
    };
  }

  private notifyCompletion(event: ProjectCompletionEvent): void {
    for (const listener of this.completionListeners) {
      try {
        listener(event);
      } catch {
        // 监听者错误不影响发放流程
      }
    }
  }

  private notify(event: RewardEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // 监听者错误不影响发放流程
      }
    }
  }

  getSets(): RewardSet[] {
    return REWARD_SETS;
  }

  async getSetProgress(setId: string): Promise<RewardSetProgress | null> {
    const set = getRewardSet(setId);
    if (!set) return null;
    const [templates, owned] = await Promise.all([
      this.getSetTemplates(set),
      collectionService.getUserCollectibles(),
    ]);
    const ownedIds = new Set(owned.map((item) => item.templateId));
    const next = templates.find((template) => !ownedIds.has(template.id)) ?? null;
    return {
      set,
      total: templates.length,
      owned: templates.filter((template) => ownedIds.has(template.id)).length,
      next,
    };
  }

  /**
   * 番茄钟真实专注完成后抽取一枚套装收藏品：可能抽到已拥有的，形成「重复掉落」。
   * 没有奖励套装或套装为空时返回 null。
   *
   * 修改1：durationMs 参与隐藏概率权重——「专注越久越容易出好东西」（见 pickRewardTemplate）。
   * 不引入可见数值系统，只影响掉落权重；random 可注入便于测试。
   */
  async grantTaskReward(
    task: Task,
    random: () => number = Math.random,
    options?: { durationMs?: number; focusSessionId?: string },
  ): Promise<UserCollectible | null> {
    const set = getRewardSet(task.rewardSetId);
    if (!set) return null;
    const templates = await this.getSetTemplates(set);
    if (!templates.length) return null;
    const template = pickRewardTemplate(templates, options?.durationMs ?? 25 * 60 * 1000, random);
    const owned = await collectionService.getUserCollectibles();
    const ownedIds = new Set(owned.map((item) => item.templateId));
    const complete = templates.every((item) => ownedIds.has(item.id));

    if (ownedIds.has(template.id)) {
      this.notify({ set, template, obtained: null, duplicate: true, complete });
      return null;
    }
    return this.grantCollectible(set, template, templates, ownedIds, task.id, "task", options?.focusSessionId);
  }

  /**
   * 长期项目奖励：按套装顺序发放下一枚尚未拥有的收藏品，绝不开出重复。
   * 项目没有奖励套装或套装已集齐时返回 null。
   */
  async grantProjectReward(project: Project): Promise<UserCollectible | null> {
    const set = getRewardSet(project.rewardSetId);
    if (!set) return null;
    const templates = await this.getSetTemplates(set);
    if (!templates.length) return null;
    const owned = await collectionService.getUserCollectibles();
    const ownedIds = new Set(owned.map((item) => item.templateId));
    const next = templates.find((template) => !ownedIds.has(template.id));
    if (!next) return null;
    return this.grantCollectible(set, next, templates, ownedIds, project.id, "project");
  }

  /**
   * 长期项目通关奖励：全部节点点亮（项目完成）时，必定掉落高品质（珍贵/限定）未拥有收藏品。
   * 优先取项目奖励套装方向中未拥有的高品质项；不足时以全池其它未拥有高品质补齐（最多 5 件，限定优先）。
   * 保证不重复；通知通关事件（App 弹全局 toast）。返回本次发放的收藏品列表。
   */
  async grantProjectCompletionReward(project: Project): Promise<UserCollectible[]> {
    const owned = await collectionService.getUserCollectibles();
    const ownedIds = new Set(owned.map((item) => item.templateId));
    const all = await collectionService.getTemplates();
    const isHighQuality = (t: CollectibleTemplate) => {
      const key = rarityKey(t.rarity);
      return key === "precious" || key === "limited";
    };
    const unownedHigh = all.filter((t) => isHighQuality(t) && !ownedIds.has(t.id));
    const grantedTemplates: CollectibleTemplate[] = [];
    const granted: UserCollectible[] = [];
    if (unownedHigh.length) {
      const set = getRewardSet(project.rewardSetId);
      let pool: CollectibleTemplate[];
      if (set) {
        const setTemplates = await this.getSetTemplates(set);
        const setIds = new Set(setTemplates.map((t) => t.id));
        const fromSet = unownedHigh.filter((t) => setIds.has(t.id));
        const others = unownedHigh
          .filter((t) => !setIds.has(t.id))
          .sort((a, b) => Number(rarityKey(b.rarity) === "limited") - Number(rarityKey(a.rarity) === "limited"));
        pool = [...fromSet, ...others];
      } else {
        pool = unownedHigh;
      }
      for (const template of pool.slice(0, 5)) {
        try {
          const obtained = await collectionService.obtainCollectible(template.id, {
            sourceType: "project",
            sourceId: project.id,
          });
          granted.push(obtained);
          grantedTemplates.push(template);
        } catch {
          // 并发等情况下已拥有 → 跳过这一件
        }
      }
    }
    this.notifyCompletion({ project, templates: grantedTemplates });
    return granted;
  }

  private async grantCollectible(
    set: RewardSet,
    template: CollectibleTemplate,
    templates: CollectibleTemplate[],
    ownedIds: Set<string>,
    sourceId: string,
    sourceType: "task" | "project",
    focusSessionId?: string,
  ): Promise<UserCollectible | null> {
    let obtained: UserCollectible;
    try {
      obtained = await collectionService.obtainCollectible(template.id, {
        sourceType,
        sourceId,
        ...(focusSessionId ? { focusSessionId } : {}),
      });
    } catch (error) {
      if (error instanceof AppError && error.code === "ALREADY_UNLOCKED") {
        this.notify({
          set,
          template,
          obtained: null,
          duplicate: true,
          complete: templates.every((item) => ownedIds.has(item.id)),
        });
        return null;
      }
      throw error;
    }
    const remaining = templates.filter((item) => item.id !== template.id && !ownedIds.has(item.id));
    this.notify({ set, template, obtained, duplicate: false, complete: remaining.length === 0 });
    return obtained;
  }

  private async getSetTemplates(set: RewardSet): Promise<CollectibleTemplate[]> {
    const all = await collectionService.getTemplates();
    const byId = new Map(all.map((template) => [template.id, template]));
    return set.templateIds
      .map((id) => byId.get(id))
      .filter((template): template is CollectibleTemplate => Boolean(template));
  }
}

export const rewardService = new RewardService();