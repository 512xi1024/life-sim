import { create } from "zustand";
import { DEFAULT_AVATAR, HAIR_ART, OUTFIT_ART, resolveConfig, type AvatarConfig } from "../assets/avatarArt";
import { AppError } from "../domain/errors";
import { SETTING_KEYS, userRepo } from "../infra/repositories/userRepo";
import { isPartUnlocked, wardrobeService, type AvatarPartKind } from "../services/wardrobeService";

/** 可装备的部位种类：四种（发色没有掉落概念，全部颜色自由选用） */
export type EquipKind = AvatarPartKind | "hairColor";

interface AvatarState {
  config: AvatarConfig;
  ready: boolean;
  init: () => Promise<void>;
  /** 装备一个部件；掉落部件必须先拥有（完成任务掉落），否则抛 VALIDATION_ERROR */
  equip: (kind: EquipKind, partId: string) => Promise<void>;
}

/** 用户的虚拟伙伴形象（发型/发色/面部/衣服），持久化在 settings 表，无需 DB 迁移 */
export const useAvatarStore = create<AvatarState>((set, get) => ({
  config: DEFAULT_AVATAR,
  ready: false,

  init: async () => {
    try {
      const stored = await userRepo.getSetting<Partial<AvatarConfig>>(SETTING_KEYS.avatar);
      const config = resolveConfig(stored && typeof stored === "object" ? stored : undefined);
      // 旧存档的 SVG 发型/衣服没有美术版立绘：默认切到美术版第一套
      if (!HAIR_ART[config.hairStyle]) config.hairStyle = DEFAULT_AVATAR.hairStyle;
      if (!OUTFIT_ART[config.outfit]) config.outfit = DEFAULT_AVATAR.outfit;
      set({ config, ready: true });
    } catch {
      // 读档失败不阻塞应用：用默认形象继续
      set({ config: { ...DEFAULT_AVATAR }, ready: true });
    }
  },

  equip: async (kind, partId) => {
    const current = get().config;
    if (current[kind] === partId) return;
    if (kind !== "hairColor") {
      const owned = await wardrobeService.getOwned();
      if (!isPartUnlocked(kind, partId, owned)) {
        throw new AppError("VALIDATION_ERROR", "这个部件还没有解锁——完成任务有机会掉落它");
      }
    }
    const next: AvatarConfig = { ...current, [kind]: partId };
    try {
      await userRepo.setSetting(SETTING_KEYS.avatar, next);
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "保存形象失败", error);
    }
    set({ config: next });
  },
}));