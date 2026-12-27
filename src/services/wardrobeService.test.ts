import { describe, expect, it, vi } from "vitest";
import { FACES, HAIR_STYLES, OUTFITS } from "../assets/avatarArt";
import { SETTING_KEYS, userRepo } from "../infra/repositories/userRepo";
import {
  BASE_UNLOCKS,
  LEGACY_WARDROBE_DROP_IDS,
  WARDROBE_DROPS,
  WARDROBE_DROP_CHANCE,
  isPartUnlocked,
  pickDrop,
  wardrobeService,
} from "./wardrobeService";

/** 固定种子的随机数，保证统计型测试稳定可复现 */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("wardrobeService：完成任务掉落换装部件", () => {
  it("pickDrop：概率未触发时返回 null", () => {
    expect(pickDrop([], 0.9, 0.5)).toBeNull();
    expect(pickDrop([], 0.34, 0)?.id).toBe(WARDROBE_DROPS[0].id);
    expect(pickDrop([], 0.349, 0.5)?.id).toBe(WARDROBE_DROPS[Math.floor(WARDROBE_DROPS.length / 2)].id);
  });

  it("pickDrop：日常掉落允许重复，已拥有的部件也可能再次摇中", () => {
    const allIds = WARDROBE_DROPS.map((d) => d.id);
    expect(pickDrop(allIds, 0.1, 0.5)?.id).toBe(WARDROBE_DROPS[Math.floor(WARDROBE_DROPS.length / 2)].id);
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

  it("pickDrop：单次专注越久，越容易出未拥有与限定部件（25 分钟保持旧版均匀）", () => {
    const owned = WARDROBE_DROPS.slice(0, 5).map((d) => d.id);
    const sample = (minutes: number) => {
      const rng = seeded(20261227);
      const n = 4000;
      let duplicate = 0;
      let limited = 0;
      for (let i = 0; i < n; i += 1) {
        const drop = pickDrop(owned, 0, rng(), WARDROBE_DROP_CHANCE, minutes * 60000);
        expect(drop).not.toBeNull();
        if (drop?.duplicate) duplicate += 1;
        if (drop?.rarity === "限定") limited += 1;
      }
      return { duplicate: duplicate / n, limited: limited / n };
    };
    const short = sample(25);
    const long = sample(75);
    // 25 分钟基线：仍允许重复（5/10 已拥有），限定占 4/10
    expect(short.duplicate).toBeGreaterThan(0.4);
    expect(short.limited).toBeGreaterThan(0.3);
    // 越久：重复更少、限定更多
    expect(long.duplicate).toBeLessThan(short.duplicate - 0.25);
    expect(long.limited).toBeGreaterThan(short.limited + 0.15);
  });

  it("rollDrop：单次专注越久越容易触发（25 分钟基线不变）", async () => {
    // 12.5 分钟：概率 0.35 × 0.875 = 0.30625，0.33 ≥ 0.30625 → 不触发
    const shortSpy = vi.spyOn(Math, "random").mockReturnValueOnce(0.33).mockReturnValueOnce(0.5);
    try {
      expect(await wardrobeService.rollDrop({ durationMs: 12.5 * 60 * 1000 })).toBeNull();
    } finally {
      shortSpy.mockRestore();
    }
    // 75 分钟：概率 0.35 × 1.5 = 0.525，0.33 < 0.525 → 触发
    const longSpy = vi.spyOn(Math, "random").mockReturnValueOnce(0.33).mockReturnValueOnce(0.5);
    try {
      const drop = await wardrobeService.rollDrop({ durationMs: 75 * 60 * 1000 });
      expect(drop).not.toBeNull();
    } finally {
      longSpy.mockRestore();
    }
  });

  it("isPartUnlocked：基础部件恒可用；掉落部件需拥有；未知部件默认解锁", () => {
    expect(isPartUnlocked("hairStyle", "art_hair_5", [])).toBe(true); // 初始默认造型
    expect(isPartUnlocked("hairStyle", "art_hair_1", [])).toBe(true); // 旧默认保留可用
    expect(isPartUnlocked("face", "art_face_1", [])).toBe(true);
    expect(isPartUnlocked("outfit", "art_outfit_1", [])).toBe(true);
    expect(isPartUnlocked("hairStyle", "art_hair_2", [])).toBe(false);
    expect(isPartUnlocked("hairStyle", "art_hair_2", ["w_art_hair_2"])).toBe(true);
    expect(isPartUnlocked("hairStyle", "hair_not_in_pool", [])).toBe(true);
  });

  it("换装清单只含美术版部件，旧 Q 版部件与掉落已移除", () => {
    for (const part of [...HAIR_STYLES, ...FACES, ...OUTFITS]) {
      expect(part.id.startsWith("art_"), part.id).toBe(true);
    }
    for (const legacyId of LEGACY_WARDROBE_DROP_IDS) {
      expect(WARDROBE_DROPS.some((drop) => drop.id === legacyId), legacyId).toBe(false);
    }
    expect(WARDROBE_DROPS.length).toBe(11);
    expect(WARDROBE_DROPS.some((drop) => drop.partId === "art_hair_5"), "默认造型部件不进掉落池").toBe(false);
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