import { describe, expect, it } from "vitest";
import { collectionService } from "./collectionService";
import { furnitureService } from "./furnitureService";
import { taskService } from "./taskService";

describe("furnitureService：家具轨道掉落", () => {
  it("专注完成按概率掉落未拥有家具，并记录来源任务与专注会话", async () => {
    const task = await taskService.createTask({ title: "专注做家具", category: "study" });
    // chanceRoll=0 < 0.25 → 触发掉落；random=0 → pickRewardTemplate 取到一件
    const dropped = await furnitureService.rollDrop(
      task.id,
      { durationMs: 25 * 60 * 1000, focusSessionId: "fs_test_1" },
      () => 0,
      () => 0,
    );
    expect(dropped).not.toBeNull();
    expect(dropped?.category).toBe("furniture");
    // 已记录为用户收藏品，来源可追溯
    const owned = await collectionService.getUserCollectibles();
    const record = owned.find((o) => o.templateId === dropped?.id);
    expect(record).toBeDefined();
    expect(record?.sourceType).toBe("task");
    expect(record?.sourceId).toBe(task.id);
    expect(record?.focusSessionId).toBe("fs_test_1");
  });

  it("未中概率（chanceRoll ≥ 0.25）不掉家具", async () => {
    const task = await taskService.createTask({ title: "没中的专注", category: "study" });
    const none = await furnitureService.rollDrop(task.id, {}, () => 0.9, () => 0);
    expect(none).toBeNull();
  });

  it("单次专注越久越容易触发家具掉落（25 分钟基线不变，75 分钟 37.5%）", async () => {
    const task = await taskService.createTask({ title: "时长影响家具掉落", category: "study" });
    // 25 分钟：实际概率 0.25，0.3 ≥ 0.25 → 不掉
    const atBaseline = await furnitureService.rollDrop(
      task.id,
      { durationMs: 25 * 60 * 1000 },
      () => 0.3,
      () => 0,
    );
    expect(atBaseline).toBeNull();
    // 75 分钟：实际概率 0.25 × 1.5 = 0.375，0.3 < 0.375 → 掉落
    const atLong = await furnitureService.rollDrop(
      task.id,
      { durationMs: 75 * 60 * 1000 },
      () => 0.3,
      () => 0,
    );
    expect(atLong).not.toBeNull();
    expect(atLong?.category).toBe("furniture");
  });

  it("家具全部集齐后返回 null（不重复掉落）", async () => {
    const task = await taskService.createTask({ title: "家具集齐", category: "study" });
    const templates = await collectionService.getTemplates();
    const furniture = templates.filter((t) => t.category === "furniture");
    expect(furniture.length).toBeGreaterThan(0);
    for (const t of furniture) {
      await collectionService.obtainCollectible(t.id, { sourceType: "manual" });
    }
    const result = await furnitureService.rollDrop(task.id, {}, () => 0, () => 0);
    expect(result).toBeNull();
  });
});