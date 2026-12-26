import { describe, expect, it, vi } from "vitest";
import { FACES, HAIR_STYLES, OUTFITS } from "../assets/avatarArt";
import { SETTING_KEYS, userRepo } from "../infra/repositories/userRepo";
import {
  BASE_UNLOCKS,
  WARDROBE_DROPS,
  isPartUnlocked,
  pickDrop,
  wardrobeService,
} from "./wardrobeService";

describe("wardrobeService：完成任务掉落换装部件", () => {
  it("pickDrop：概率未触发时返回 null", () => {
    expect(pickDrop([], 0.9, 0.5)).toBeNull();
    expect(pickDrop([], 0.34, 0)?.id).toBe(WARDROBE_DROPS[0].id);
    expect(pickDrop([], 0.349, 0.5)?.id).toBe(WARDROBE_DROPS[5].id);
  });

  it("pickDrop：日常掉落允许重复，已拥有的部件也可能再次摇中", () => {
    const allIds = WARDROBE_DROPS.map((d) => d.id);
    expect(pickDrop(allIds, 0.1, 0.5)?.id).toBe(WARDROBE_DROPS[5].id);
    expect(pickDrop(allIds, 0.1, 0.5)?.duplicate).toBe(true);
    const partial = allIds.slice(0, 1);
    const duplicate = pickDrop(partial, 0.1, 0);
    expect(duplicate?.id).toBe(WARDROBE_DROPS[0].id);
    expect(duplicate?.duplicate).toBe(true);
    expect(pickDrop([], 0.1, 0)?.duplicate).toBe(false);
  });

  it("pickDrop：pickRoll 在候选内确定性选取", () => {
    const last = pickDrop([], 0.1, 0.999);
    expect(last?.id).toBe(WARDROBE_DROPS[WARDROBE_DROPS.length - 1].id);
    const first = pickDrop([], 0.1, 0);
    expect(first?.id).toBe(WARDROBE_DROPS[0].id);
  });

  it("isPartUnlocked：基础部件恒可用；掉落部件需拥有；未知部件默认解锁", () => {
    expect(isPartUnlocked("hairStyle", "hair_short", [])).toBe(true);
    expect(isPartUnlocked("face", "face_gentle", [])).toBe(true);
    expect(isPartUnlocked("outfit", "outfit_tee", [])).toBe(true);
    expect(isPartUnlocked("hairStyle", "hair_tails", [])).toBe(false);
    expect(isPartUnlocked("hairStyle", "hair_tails", ["w_hair_tails"])).toBe(true);
    expect(isPartUnlocked("hairStyle", "hair_not_in_pool", [])).toBe(true);
  });

  it("rollDrop：触发时写入 wardrobeOwned 并通知订阅者", async () => {
    const received: string[] = [];
    const unsubscribe = wardrobeService.subscribe((drop) => received.push(drop.id));
    // rollDrop 依次消耗两次 Math.random：第一次是概率 roll，第二次是选取 roll
    const rolls = [0.1, 0];
    const spy = vi.spyOn(Math, "random").mockImplementation(() => rolls.shift() ?? 0.5);
    try {
      const drop = await wardrobeService.rollDrop();
      expect(drop?.id).toBe(WARDROBE_DROPS[0].id);
      expect(received).toEqual([WARDROBE_DROPS[0].id]);
      expect(await wardrobeService.getOwned()).toEqual([WARDROBE_DROPS[0].id]);
      const stored = await userRepo.getSetting<string[]>(SETTING_KEYS.wardrobeOwned);
      expect(stored).toEqual([WARDROBE_DROPS[0].id]);
    } finally {
      spy.mockRestore();
      unsubscribe();
    }
  });

  it("rollDrop：重复掉落会通知但不重复入袋", async () => {
    const first = WARDROBE_DROPS[0].id;
    await userRepo.setSetting(SETTING_KEYS.wardrobeOwned, [first]);
    const received: Array<{ id: string; duplicate?: boolean }> = [];
    const unsubscribe = wardrobeService.subscribe((drop) => received.push(drop));
    const spy = vi.spyOn(Math, "random").mockReturnValueOnce(0.1).mockReturnValueOnce(0);
    try {
      const drop = await wardrobeService.rollDrop();
      expect(drop?.id).toBe(first);
      expect(drop?.duplicate).toBe(true);
      expect(received).toHaveLength(1);
      expect(received[0]?.duplicate).toBe(true);
      expect(await wardrobeService.getOwned()).toEqual([first]);
    } finally {
      spy.mockRestore();
      unsubscribe();
    }
  });

  it("rollDrop：概率未触发时静默（不落袋、不通知）", async () => {
    const received: string[] = [];
    const unsubscribe = wardrobeService.subscribe((drop) => received.push(drop.id));
    const spy = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      const drop = await wardrobeService.rollDrop();
      expect(drop).toBeNull();
      expect(received).toHaveLength(0);
      expect(await wardrobeService.getOwned()).toEqual([]);
    } finally {
      spy.mockRestore();
      unsubscribe();
    }
  });

  it("掉落池与 avatarArt 部件清单一致（防止美术与数据脱节）", () => {
    const hairIds = new Set(HAIR_STYLES.map((p) => p.id));
    const faceIds = new Set(FACES.map((p) => p.id));
    const outfitIds = new Set(OUTFITS.map((p) => p.id));
    for (const drop of WARDROBE_DROPS) {
      if (drop.kind === "hairStyle") expect(hairIds.has(drop.partId), drop.partId).toBe(true);
      if (drop.kind === "face") expect(faceIds.has(drop.partId), drop.partId).toBe(true);
      if (drop.kind === "outfit") expect(outfitIds.has(drop.partId), drop.partId).toBe(true);
    }
    for (const id of BASE_UNLOCKS.hairStyle) expect(hairIds.has(id), id).toBe(true);
    for (const id of BASE_UNLOCKS.face) expect(faceIds.has(id), id).toBe(true);
    for (const id of BASE_UNLOCKS.outfit) expect(outfitIds.has(id), id).toBe(true);
  });
});