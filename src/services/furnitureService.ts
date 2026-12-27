import { collectionService } from "./collectionService";
import { pickRewardTemplate } from "./rewardService";
import { dropChanceFactor, NEUTRAL_FOCUS_MINUTES } from "../domain/dropRate";
import type { CollectibleTemplate } from "../types";

/** 每次真实专注完成时，掉落一件家具的基础概率（25 分钟基线；时长越长实际概率越高） */
const FURNITURE_DROP_CHANCE = 0.25;

export interface FurnitureDropEvent {
  template: CollectibleTemplate;
}

export type FurnitureDropListener = (event: FurnitureDropEvent) => void;

/**
 * 家具轨道（掉落三大类之一：换装 / 系列 / 家具）。
 * 专注完成时约 25% 基础概率掉落一件「尚未拥有」的家具；单次专注越久，
 * 实际触发概率越高（25 分钟 25%，75 分钟封顶约 37.5%），且越容易出珍贵家具
 * （与套装掉落共用「专注时长 → 稀有度」隐藏权重），保证不重复（只抽未拥有），家具集齐后返回 null。
 * 家具是可摆放/替换的收藏品：获得后经 roomService.placeItem 摆进房间展示位。
 * chanceRoll / random 可注入，便于测试。
 */
class FurnitureService {
  private listeners = new Set<FurnitureDropListener>();

  subscribe(listener: FurnitureDropListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(event: FurnitureDropEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // 监听者异常不影响掉落流程
      }
    }
  }

  async rollDrop(
    taskId: string,
    options?: { durationMs?: number; focusSessionId?: string },
    chanceRoll: () => number = Math.random,
    random: () => number = Math.random,
  ): Promise<CollectibleTemplate | null> {
    const durationMs = options?.durationMs ?? NEUTRAL_FOCUS_MINUTES * 60 * 1000;
    const chance = FURNITURE_DROP_CHANCE * dropChanceFactor(durationMs / 60000);
    if (chanceRoll() >= chance) return null;
    const all = await collectionService.getTemplates();
    const furniture = all.filter((t) => t.category === "furniture");
    if (!furniture.length) return null;
    const owned = await collectionService.getUserCollectibles();
    const ownedIds = new Set(owned.map((u) => u.templateId));
    const unowned = furniture.filter((t) => !ownedIds.has(t.id));
    if (!unowned.length) return null;
    const template = pickRewardTemplate(unowned, durationMs, random);
    try {
      await collectionService.obtainCollectible(template.id, {
        sourceType: "task",
        sourceId: taskId,
        ...(options?.focusSessionId ? { focusSessionId: options.focusSessionId } : {}),
      });
    } catch {
      // 并发等情况下已拥有 → 静默跳过这次家具掉落
      return null;
    }
    this.notify({ template });
    return template;
  }
}

export const furnitureService = new FurnitureService();