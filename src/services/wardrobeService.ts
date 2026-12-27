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

/** 旧 Q 版 SVG 部件的掉落 id：已随旧部件一起从换装清单移除，仅用于识别存档里的历史掉落 */
export const LEGACY_WARDROBE_DROP_IDS: string[] = [
  "w_hair_tails",
  "w_hair_pony",
  "w_hair_curly",
  "w_hair_bun",
  "w_face_round",
  "w_face_sleepy",
  "w_face_star",
  "w_outfit_hoodie",
  "w_outfit_uniform",
  "w_outfit_cloak",
];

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

/**
 * 基础部件：不需要掉落，始终可用。三套默认美术版（花饰麻花辫 / 异色瞳 / 麦穗田园装）。
 * hairColor 不在掉落体系里；换装界面已移除发色选项，字段仅作旧 SVG 兼容。
 */
export const BASE_UNLOCKS: Record<AvatarPartKind, string[]> = {
  hairStyle: ["art_hair_1"],
  face: ["art_face_1"],
  outfit: ["art_outfit_1"],
};

/** 可掉落的部件池（12 件，全部是美术版部件；旧 Q 版部件已移除） */
export const WARDROBE_DROPS: WardrobeDrop[] = [
  { id: "w_art_hair_2", name: "栗棕卷发", kind: "hairStyle", partId: "art_hair_2", rarity: "珍贵", flavor: "软软卷卷，像把午后的阳光揉进了发梢。" },
  { id: "w_art_hair_3", name: "粉樱波波", kind: "hairStyle", partId: "art_hair_3", rarity: "珍贵", flavor: "粉粉的一刀，把春天剪成刚刚好的长度。" },
  { id: "w_art_hair_4", name: "森系双马尾", kind: "hairStyle", partId: "art_hair_4", rarity: "珍贵", flavor: "两束小辫子一甩，连风都跟着跑起来。" },
  { id: "w_art_hair_5", name: "星紫侧马尾", kind: "hairStyle", partId: "art_hair_5", rarity: "珍贵", flavor: "把一小片星空束在耳后，走路也会发光。" },
  { id: "w_art_face_2", name: "绿眸", kind: "face", partId: "art_face_2", rarity: "珍贵", flavor: "望一眼春天，眼睛就染上了新叶的颜色。" },
  { id: "w_art_face_3", name: "粉眸", kind: "face", partId: "art_face_3", rarity: "限定", flavor: "看什么都带着一点草莓色的好心情。" },
  { id: "w_art_face_4", name: "困困眼", kind: "face", partId: "art_face_4", rarity: "珍贵", flavor: "雾气蒙蒙的眼睛，写着「再睡五分钟」。" },
  { id: "w_art_face_5", name: "甜笑", kind: "face", partId: "art_face_5", rarity: "限定", flavor: "笑起来的时候，空气里也会冒出小甜泡。" },
  { id: "w_art_outfit_2", name: "小青蛙背带", kind: "outfit", partId: "art_outfit_2", rarity: "珍贵", flavor: "呱——背带里兜着一整个夏天。" },
  { id: "w_art_outfit_3", name: "猫爪斗篷", kind: "outfit", partId: "art_outfit_3", rarity: "限定", flavor: "披上以后，连伸懒腰都像猫咪一样。" },
  { id: "w_art_outfit_4", name: "黑白洛丽塔", kind: "outfit", partId: "art_outfit_4", rarity: "珍贵", flavor: "裙摆一旋，把日子过成一首优雅的小诗。" },
  { id: "w_art_outfit_5", name: "雏菊工装", kind: "outfit", partId: "art_outfit_5", rarity: "限定", flavor: "口袋里塞满雏菊，干活也有花香陪着。" },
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