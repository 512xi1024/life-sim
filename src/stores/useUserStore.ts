import { create } from "zustand";
import { AppError, errorMessage } from "../domain/errors";
import { SETTING_KEYS, userRepo } from "../infra/repositories/userRepo";
import { profileService, type ProfileInput, type ProfileStats } from "../services/profileService";
import type { UserProfile } from "../types";

interface UserState {
  profile: UserProfile | null;
  stats: ProfileStats | null;
  reduceMotion: boolean;
  soundEnabled: boolean;
  ambientEnabled: boolean;
  onboardingCompleted: boolean;
  loading: boolean;
  statsLoading: boolean;
  error: string | null;
  init: () => Promise<void>;
  loadProfile: () => Promise<void>;
  loadStats: () => Promise<void>;
  saveProfile: (input: ProfileInput) => Promise<void>;
  uploadAvatar: (file: File) => Promise<void>;
  removeAvatar: () => Promise<void>;
  setReduceMotion: (value: boolean) => Promise<void>;
  setSoundEnabled: (value: boolean) => Promise<void>;
  setAmbientEnabled: (value: boolean) => Promise<void>;
  completeOnboarding: () => Promise<void>;
}

export const useUserStore = create<UserState>((set) => ({
  profile: null,
  stats: null,
  reduceMotion: false,
  soundEnabled: true,
  ambientEnabled: false,
  onboardingCompleted: false,
  loading: true,
  statsLoading: false,
  error: null,

  init: async () => {
    try {
      const [profile, reduce, soundOn, ambientOn, onboarded] = await Promise.all([
        profileService.getProfile(),
        userRepo.getSetting<boolean>(SETTING_KEYS.reduceMotion),
        userRepo.getSetting<boolean>(SETTING_KEYS.soundEnabled),
        userRepo.getSetting<boolean>(SETTING_KEYS.ambientEnabled),
        userRepo.getSetting<boolean>(SETTING_KEYS.onboardingCompleted),
      ]);
      set({
        profile,
        reduceMotion: Boolean(reduce),
        // 音效默认开启：只有显式存过 false 才算关闭
        soundEnabled: soundOn !== false,
        // 白噪音默认关闭：只有用户主动开启并保存过 true 才播放
        ambientEnabled: ambientOn === true,
        onboardingCompleted: onboarded === true,
        loading: false,
        error: null,
      });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
    }
  },

  loadProfile: async () => {
    try {
      const profile = await profileService.getProfile();
      set({ profile, error: null });
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  loadStats: async () => {
    set({ statsLoading: true });
    try {
      const stats = await profileService.getStats();
      set({ stats, statsLoading: false });
    } catch (error) {
      set({ statsLoading: false });
      throw error;
    }
  },

  saveProfile: async (input) => {
    const profile = await profileService.updateProfile(input);
    set({ profile });
  },

  uploadAvatar: async (file) => {
    const profile = await profileService.uploadAvatar(file);
    set({ profile });
  },

  removeAvatar: async () => {
    const profile = await profileService.removeAvatar();
    set({ profile });
  },

  setReduceMotion: async (value) => {
    try {
      await userRepo.setSetting(SETTING_KEYS.reduceMotion, value);
      set({ reduceMotion: value });
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "保存动效设置失败", error);
    }
  },

  setSoundEnabled: async (value) => {
    try {
      await userRepo.setSetting(SETTING_KEYS.soundEnabled, value);
      set({ soundEnabled: value });
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "保存音效设置失败", error);
    }
  },

  setAmbientEnabled: async (value) => {
    try {
      await userRepo.setSetting(SETTING_KEYS.ambientEnabled, value);
      set({ ambientEnabled: value });
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "保存白噪音设置失败", error);
    }
  },

  completeOnboarding: async () => {
    try {
      await userRepo.setSetting(SETTING_KEYS.onboardingCompleted, true);
      set({ onboardingCompleted: true });
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "保存引导状态失败", error);
    }
  },
}));

export function getErrorMessage(error: unknown): string {
  return errorMessage(error);
}
