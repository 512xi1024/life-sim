import { describe, expect, it } from "vitest";
import {
  dropChanceFactor,
  durationFactor,
  ownedPenalty,
  pickWeighted,
  rarityBoost,
  unownedBoost,
  wardrobeRarityBoost,
} from "./dropRate";

describe("dropRate：专注时长 → 隐藏掉落权重", () => {
  it("时长因子：25 分钟为中性基线，夹具夹在 [-0.5, 2]", () => {
    expect(durationFactor(25)).toBe(0);
    expect(durationFactor(50)).toBe(1);
    expect(durationFactor(75)).toBe(2);
    expect(durationFactor(200)).toBe(2);
    expect(durationFactor(12.5)).toBe(-0.5);
    expect(durationFactor(1)).toBe(-0.5);
  });

  it("越久越偏向高品级：普通权重下降，珍贵/限定/纪念上升；25 分钟时均为 1", () => {
    for (const rarity of ["普通", "珍贵", "限定", "纪念"]) {
      expect(rarityBoost(rarity, 25)).toBe(1);
    }
    expect(rarityBoost("普通", 75)).toBeLessThan(1);
    expect(rarityBoost("珍贵", 75)).toBeGreaterThan(1);
    expect(rarityBoost("限定", 75)).toBeGreaterThan(rarityBoost("珍贵", 75));
    expect(rarityBoost("纪念", 75)).toBeGreaterThan(rarityBoost("限定", 75));
    expect(rarityBoost("限定", 10)).toBeLessThan(1);
  });

  it("衣橱：25 分钟保持旧版均匀（全部为 1），越久越偏向限定", () => {
    expect(wardrobeRarityBoost("珍贵", 25)).toBe(1);
    expect(wardrobeRarityBoost("限定", 25)).toBe(1);
    expect(wardrobeRarityBoost("限定", 75)).toBeGreaterThan(wardrobeRarityBoost("珍贵", 75));
    expect(wardrobeRarityBoost("珍贵", 75)).toBeGreaterThan(1);
    expect(wardrobeRarityBoost("限定", 10)).toBeLessThan(1);
  });

  it("未拥有权重随时长上升，已拥有权重随时长下降；25 分钟时都为 1", () => {
    expect(unownedBoost(25)).toBe(1);
    expect(ownedPenalty(25)).toBe(1);
    expect(unownedBoost(75)).toBeGreaterThan(unownedBoost(50));
    expect(unownedBoost(50)).toBeGreaterThan(unownedBoost(25));
    expect(ownedPenalty(75)).toBeLessThan(ownedPenalty(50));
    expect(ownedPenalty(50)).toBeLessThan(ownedPenalty(25));
    expect(unownedBoost(10)).toBeLessThan(1);
    expect(ownedPenalty(10)).toBeGreaterThan(1);
    // 越久越不容易重复：75 分钟时未拥有权重远高于已拥有
    expect(unownedBoost(75) / ownedPenalty(75)).toBeGreaterThan(10);
  });

  it("有触发概率的轨道：25 分钟为 1，75 分钟封顶 1.5", () => {
    expect(dropChanceFactor(25)).toBe(1);
    expect(dropChanceFactor(75)).toBe(1.5);
    expect(dropChanceFactor(150)).toBe(1.5);
    expect(dropChanceFactor(12.5)).toBe(0.875);
    expect(dropChanceFactor(1)).toBe(0.875);
  });

  it("pickWeighted：等权重与 floor(random * n) 一致，可精确到达首尾", () => {
    const items = ["a", "b", "c", "d"];
    const weights = [1, 1, 1, 1];
    expect(pickWeighted(items, weights, () => 0)).toBe("a");
    expect(pickWeighted(items, weights, () => 0.25)).toBe("b");
    expect(pickWeighted(items, weights, () => 0.5)).toBe("c");
    expect(pickWeighted(items, weights, () => 0.999)).toBe("d");
    // 权重更大的项在同样随机数下更容易被选中
    expect(pickWeighted(items, [1, 5, 1, 1], () => 0.3)).toBe("b");
    expect(pickWeighted(items, [0, 0, 0, 0], () => 0.5)).toBe("d");
    expect(pickWeighted([], [], () => 0.5)).toBeNull();
  });
});
