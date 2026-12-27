/**
 * 专注掉落概率模型（隐藏权重，不引入可见数值系统）。
 *
 * 番茄钟真实走完时，三条掉落轨道（套装收藏品 / 衣橱部件 / 家具）共用本模块：
 * - 单次专注时长越长 → 高品级权重越高、未拥有物品权重越高、触发掉落的概率也略高；
 * - 25 分钟为中性基线（权重与旧版完全一致，兼容已有行为与测试）；
 * - 时长因子 t 夹在 [-0.5, 2]（约 12.5 分钟 ~ 75 分钟），防止极端时长下权重失衡；
 * - 重复掉落依然可能发生，只是越久越不容易重复。
 */

export const NEUTRAL_FOCUS_MINUTES = 25;

export type RarityKey = "normal" | "precious" | "limited" | "commemorative";

/** 稀有度归一化：seedData 存中文（普通/珍贵/限定/纪念），内部权重逻辑用英文键。 */
export function rarityKey(rarity: string | undefined): RarityKey {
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

/** 各稀有度基础权重：越稀有的基础权重越低。 */
export const RARITY_BASE_WEIGHT: Record<RarityKey, number> = {
  normal: 1,
  precious: 0.6,
  limited: 0.32,
  commemorative: 0.16,
};

/** 时长因子：25 分钟 = 0（中性基线）；每多 25 分钟 +1；夹在 [-0.5, 2]。 */
export function durationFactor(minutes: number): number {
  return Math.max(-0.5, Math.min(2, (minutes - NEUTRAL_FOCUS_MINUTES) / 25));
}

/**
 * 套装 / 家具的稀有度时长加成（含普通→纪念四档）：
 * 时长提升高稀有度权重、压低普通权重；25 分钟时为 1。
 */
export function rarityBoost(rarity: string | undefined, minutes: number): number {
  const t = durationFactor(minutes);
  switch (rarityKey(rarity)) {
    case "normal":
      return Math.max(0.4, 1 - 0.25 * t);
    case "precious":
      return Math.max(0.6, 1 + 0.4 * t);
    case "limited":
      return Math.max(0.5, 1 + 0.7 * t);
    case "commemorative":
      return Math.max(0.4, 1 + 0.9 * t);
  }
}

/**
 * 衣橱部件的稀有度时长加成（只有珍贵 / 限定）：
 * 25 分钟时全部为 1（保持旧版均匀抽取），越长越偏向限定、压低珍贵。
 */
export function wardrobeRarityBoost(rarity: string | undefined, minutes: number): number {
  const t = durationFactor(minutes);
  const key = rarityKey(rarity);
  if (key === "limited") return Math.max(0.5, 1 + 0.9 * t);
  if (key === "precious" || key === "commemorative") return Math.max(0.7, 1 + 0.4 * t);
  return Math.max(0.7, 1 - 0.2 * t);
}

/** 未拥有权重：25 分钟 = 1；越长越容易开出没有的，短时反而降低。 */
export function unownedBoost(minutes: number): number {
  const t = durationFactor(minutes);
  return Math.max(0.4, 1 + 2.5 * t);
}

/** 已拥有权重：25 分钟 = 1；越长越不容易重复，短时略微提高。 */
export function ownedPenalty(minutes: number): number {
  const t = durationFactor(minutes);
  return Math.max(0.25, 1 - 0.35 * t);
}

/** 有触发概率的轨道（衣橱 / 家具）的时长系数：25 分钟 = 1，75 分钟封顶 1.5，短时最低 0.875。 */
export function dropChanceFactor(minutes: number): number {
  const t = durationFactor(minutes);
  return Math.max(0.7, 1 + 0.25 * t);
}

/**
 * 加权随机（random 返回 [0, 1)）：
 * - 等权重时与 floor(random * n) 的结果一致（random=0 → 第一项，接近 1 → 最后一项）；
 * - weights 与 items 等长；负权重按 0 处理。
 */
export function pickWeighted<T>(items: T[], weights: number[], random: () => number): T | null {
  if (!items.length) return null;
  const safeWeights = weights.map((w) => Math.max(0, w));
  const total = safeWeights.reduce((sum, w) => sum + w, 0);
  if (!(total > 0)) return items[items.length - 1] ?? null;
  let roll = random() * total;
  for (let i = 0; i < items.length; i += 1) {
    const weight = safeWeights[i]!;
    if (roll < weight) return items[i]!;
    roll -= weight;
  }
  return items[items.length - 1]!;
}
