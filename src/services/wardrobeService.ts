/**
 * 衣橱掉落服务。
 *
 * 完成任务后有一定概率掉落「换装部件」（发型 / 面部 / 衣服）。
 * 基础部件始终可用；掉落部件记在 settings 表的 wardrobeOwned 里（无需 DB 迁移）。
 * 掉落后通过 subscribe 通知 UI（首页/全局 toast + 音效）。
 */
import { SETTING_KEYS, userRepo } from "../infra/repositories/userRepo";
import {
  dropChanceFactor,
  NEUTRAL_FOCUS_MINUTES,
  ownedPenalty,
  pickWeighted,
  unownedBoost,
  wardrobeRarityBoost,
} from "../domain/dropRate";

/** 换装部件的种类（与 avatarArt.renderPartPreview 的 kind 对齐） */
export type AvatarPartKind = "hairStyle" | "face" | "outfit";

export interface WardrobeDrop {
  /** 掉落物 id（存进 wardrobeOwned） */
  id: string;
  /** 展示名 */
  name: string;
  /** 对应 avatarArt 的部件种类 */
  kind: AvatarPartKind;
  /** 对应 avatarArt 的部件 id */
  partId: string;
  rarity: string;
  /** 掉落提示文案 */
  flavor: string;
  /** 本次掉落是否重复（日常任务掉落允许与已有部件重复） */
  duplicate?: boolean;
}

/** 任务完成后的掉落概率 */
export const WARDROBE_DROP_CHANCE = 0.35;

/** 基础部件：不需要掉落，始终可用（hairColor 不在掉落体系里；换装界面已移除发色选项，字段仅作旧 SVG 兼容） */
export const BASE_UNLOCKS: Record<AvatarPartKind, string[]> = {
  hairStyle: ["hair_short", "hair_bob"],
  face: ["art_face_1", "art_face_2", "art_face_3", "art_face_4", "art_face_5"],
  outfit: ["outfit_tee", "outfit_sweater"],
};

/** 可掉落的部件池（10 件） */
export const WARDROBE_DROPS: WardrobeDrop[] = [
  { id: "w_hair_tails", name: "双马尾", kind: "hairStyle", partId: "hair_tails", rarity: "珍贵", flavor: "跑起来会一甩一甩的，风也是朋友。" },
  { id: "w_hair_pony", name: "高马尾", kind: "hairStyle", partId: "hair_pony", rarity: "珍贵", flavor: "把精神扎得高高的，去见今天的自己。" },
  { id: "w_hair_curly", name: "云朵卷", kind: "hairStyle", partId: "hair_curly", rarity: "限定", flavor: "像把一朵云戴在了头上，软着陆。" },
  { id: "w_hair_bun", name: "丸子头", kind: "hairStyle", partId: "hair_bun", rarity: "珍贵", flavor: "一团团起来的元气，学习也不打扰。" },
  { id: "w_face_round", name: "圆圆眼", kind: "face", partId: "face_round", rarity: "珍贵", flavor: "对世界保持好奇的第一双眼睛。" },
  { id: "w_face_sleepy", name: "困困脸", kind: "face", partId: "face_sleepy", rarity: "珍贵", flavor: "眼皮在打架，但任务还没做完呢。" },
  { id: "w_face_star", name: "星星眼", kind: "face", partId: "face_star", rarity: "限定", flavor: "看到喜欢的事情时，眼睛里有光。" },
  { id: "w_outfit_hoodie", name: "连帽卫衣", kind: "outfit", partId: "outfit_hoodie", rarity: "珍贵", flavor: "把帽子一戴，专注模式即刻开启。" },
  { id: "w_outfit_uniform", name: "学院制服", kind: "outfit", partId: "outfit_uniform", rarity: "限定", flavor: "穿上它，今天也是正经学习的一天。" },
  { id: "w_outfit_cloak", name: "魔法披风", kind: "outfit", partId: "outfit_cloak", rarity: "限定", flavor: "风起的时候，披风替你说：我准备好了。" },
];

/**
 * 纯函数摇一次掉落，便于测试：
 * - 实际概率 = chance × dropChanceFactor(时长)：单次专注越久越容易触发（25 分钟 = 原概率，基线不变）；
 * - chanceRoll ≥ 实际概率 → 未触发掉落，返回 null；
 * - 否则按「稀有度时长加成 × 未拥有加成 / 已拥有折减」加权用 pickRoll 选一件；
 *   25 分钟且不传 durationMs 时权重全为 1，与旧版均匀抽取结果完全一致；
 *   时长越长越容易出未拥有的、以及更高品级（限定）的部件，已经拥有的仍可能再次摇中（带 duplicate 标记）。
 */
export function pickDrop(
  ownedIds: string[],
  chanceRoll: number,
  pickRoll: number,
  chance: number = WARDROBE_DROP_CHANCE,
  durationMs: number = NEUTRAL_FOCUS_MINUTES * 60 * 1000,
): WardrobeDrop | null {
  const minutes = durationMs / 60000;
  if (chanceRoll >= chance * dropChanceFactor(minutes)) return null;
  const candidates = WARDROBE_DROPS;
  if (candidates.length === 0) return null;
  const ownedSet = new Set(ownedIds);
  const weights = candidates.map((candidate) => {
    const ownership = ownedSet.has(candidate.id) ? ownedPenalty(minutes) : unownedBoost(minutes);
    return wardrobeRarityBoost(candidate.rarity, minutes) * ownership;
  });
  const drop = pickWeighted(candidates, weights, () => pickRoll) ?? candidates[candidates.length - 1]!;
  return { ...drop, duplicate: ownedSet.has(drop.id) };
}

/** 判断某个部件是否可用：基础部件恒可用；掉落部件需在 wardrobeOwned 里 */
export function isPartUnlocked(kind: AvatarPartKind, partId: string, ownedIds: string[]): boolean {
  if (BASE_UNLOCKS[kind]?.includes(partId)) return true;
  const drop = WARDROBE_DROPS.find((d) => d.kind === kind && d.partId === partId);
  return drop ? ownedIds.includes(drop.id) : true;
}

type WardrobeListener = (drop: WardrobeDrop) => void;

const listeners = new Set<WardrobeListener>();

export const wardrobeService = {
  /** 已拥有的掉落部件 id */
  async getOwned(): Promise<string[]> {
    const owned = await userRepo.getSetting<string[]>(SETTING_KEYS.wardrobeOwned);
    return Array.isArray(owned) ? owned : [];
  },

  /**
   * 完成任务后摇一次掉落。触发则写入 wardrobeOwned 并通知订阅者（重复掉落也会通知，但不重复入袋）；
   * 未触发时返回 null（静默）。
   * durationMs（单次专注时长）驱动隐藏权重：越久越容易触发、越容易出未拥有的和更高品级的部件。
   */
  async rollDrop(options?: { durationMs?: number }): Promise<WardrobeDrop | null> {
    const owned = await this.getOwned();
    const durationMs = options?.durationMs ?? NEUTRAL_FOCUS_MINUTES * 60 * 1000;
    const drop = pickDrop(owned, Math.random(), Math.random(), WARDROBE_DROP_CHANCE, durationMs);
    if (!drop) return null;
    if (!drop.duplicate) {
      try {
        await userRepo.setSetting(SETTING_KEYS.wardrobeOwned, [...owned, drop.id]);
      } catch {
        // 写入失败不影响主流程，只是本次掉落不落袋
        return null;
      }
    }
    for (const listener of listeners) {
      try {
        listener(drop);
      } catch {
        /* 订阅者异常不影响掉落流程 */
      }
    }
    return drop;
  },

  subscribe(listener: WardrobeListener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};