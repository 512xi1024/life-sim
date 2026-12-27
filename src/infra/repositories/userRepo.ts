import { getDb } from "../db";
import type { StoredFile, UserProfile } from "../../types";

export const SETTING_KEYS = {
  profile: "profile",
  initialized: "initialized",
  reduceMotion: "reduceMotion",
  soundEnabled: "soundEnabled",
  /** 首页白噪音（CC0 录音：细雨 / 鸟鸣 / 书桌写字 / 炉火 / 溪水）是否开启（boolean，默认 false） */
  ambientEnabled: "ambientEnabled",
  /** AvatarConfig（换装形象：发型/面部/衣服；hairColor 仅作旧 SVG 兼容字段），存 settings 表避免 DB 迁移 */
  avatar: "avatar",
  /** 已掉落的衣橱部件 id 数组（string[]），基础部件不在此列、始终可用 */
  wardrobeOwned: "wardrobeOwned",
  /** 桌面宠物是否开启（boolean，默认 true） */
  petEnabled: "petEnabled",
  /** 桌面宠物 idle 提醒阈值（分钟，number，默认 10） */
  petIdleMinutes: "petIdleMinutes",
  /** 开场引导故事是否已完成（boolean，默认 false；未完成时首次启动显示 onboarding） */
  onboardingCompleted: "onboardingCompleted",
  /** 首页左侧菜单顺序（string[]，拖拽排序后保存；缺省见 HomePage 的 DEFAULT_MENU_ORDER） */
  homeMenuOrder: "homeMenuOrder",
  /** 自己的联机好友码（string，如 MW-7K3Q；首次打开添加好友时生成，联机为演示模拟） */
  friendCode: "friendCode",
} as const;

export const userRepo = {
  async getSetting<T>(key: string): Promise<T | undefined> {
    const row = await getDb().settings.get(key);
    return row?.value as T | undefined;
  },
  async setSetting(key: string, value: unknown): Promise<void> {
    await getDb().settings.put({ key, value });
  },
  async getProfile(): Promise<UserProfile | undefined> {
    return this.getSetting<UserProfile>(SETTING_KEYS.profile);
  },
  async setProfile(profile: UserProfile): Promise<void> {
    await this.setSetting(SETTING_KEYS.profile, profile);
  },

  async getFile(id: string): Promise<StoredFile | undefined> {
    return getDb().files.get(id);
  },
  async addFile(file: StoredFile): Promise<void> {
    await getDb().files.add(file);
  },
  async deleteFile(id: string): Promise<void> {
    await getDb().files.delete(id);
  },
  async listFiles(): Promise<StoredFile[]> {
    return getDb().files.toArray();
  },
};
