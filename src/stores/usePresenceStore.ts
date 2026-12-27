import { create } from "zustand";
import { SETTING_KEYS, userRepo } from "../infra/repositories/userRepo";
import { sound } from "../services/soundService";

/**
 * 桌面宠物的「在场状态」：监督工作/学习的 idle 检测。
 *
 * 启发式（浏览器端能做到的最大程度贴近需求）：
 * - 只有当前标签页可见时才提醒——刷课/跑 AI/跑代码往往在别的标签页或别的程序里，
 *   页面隐藏时保持安静；回到页面时按「新活动」处理。
 * - idle 达到阈值（默认 10 分钟，可调）→ 提示音 + 气泡提醒；
 * - 「等待模式」手动开关：明确在等结果时打开，宠物不再提醒。
 */

export type PresencePhase = "off" | "waiting" | "active" | "restless" | "nagging";

/** 可选的 idle 阈值（分钟） */
export const IDLE_OPTIONS = [5, 10, 15, 30] as const;

export const NAG_MESSAGES = [
  "嘿——又发呆了吗？",
  "休息一小会儿，转转肩膀......继续努力吧！",
  "说好的陪我熬制魔药呢......",
  "喝口水吧我们就去熬制魔药吧！",
  "也许你会想和我一起去收集新物品？",
  "要不要去看看那个拖了很久的任务？就一个～",
];

/** 进入「坐立不安」的 idle 比例（达到阈值的 60% 但未到阈值：宠物打哈欠，不出声） */
const RESTLESS_RATIO = 0.6;

interface PresenceState {
  enabled: boolean;
  idleMinutes: number;
  waitingMode: boolean;
  phase: PresencePhase;
  nagMessage: string | null;
  /** 本轮提醒是否已经响过（防止每 15s 重复响） */
  nagFired: boolean;
  lastActivityAt: number;
  ready: boolean;
  init: () => Promise<void>;
  /** 用户产生活动（指针/键盘/回到页面）时调用 */
  markActivity: () => void;
  /** 由 PetWidget 的 interval 驱动：评估当前阶段，必要时提醒一次 */
  tick: () => void;
  /** 点掉气泡（不重置计时，只是不再显示这条提醒） */
  dismissNag: () => void;
  setEnabled: (value: boolean) => void;
  setWaitingMode: (value: boolean) => void;
  setIdleMinutes: (minutes: number) => void;
}

export const usePresenceStore = create<PresenceState>((set, get) => ({
  enabled: false,
  idleMinutes: 10,
  waitingMode: false,
  phase: "active",
  nagMessage: null,
  nagFired: false,
  lastActivityAt: Date.now(),
  ready: false,

  init: async () => {
    try {
      const [enabled, minutes] = await Promise.all([
        userRepo.getSetting<boolean>(SETTING_KEYS.petEnabled),
        userRepo.getSetting<number>(SETTING_KEYS.petIdleMinutes),
      ]);
      set({
        enabled: typeof enabled === "boolean" ? enabled : false,
        idleMinutes: typeof minutes === "number" && minutes >= 1 && minutes <= 120 ? minutes : 10,
        lastActivityAt: Date.now(),
        ready: true,
      });
    } catch {
      set({ ready: true });
    }
  },

  markActivity: () => {
    set({ lastActivityAt: Date.now(), phase: "active", nagMessage: null, nagFired: false });
  },

  tick: () => {
    const { enabled, waitingMode, idleMinutes, lastActivityAt, nagFired } = get();
    if (!enabled) {
      if (get().phase !== "off") set({ phase: "off", nagMessage: null });
      return;
    }
    if (waitingMode) {
      set({ phase: "waiting", nagMessage: null, nagFired: false });
      return;
    }
    // 页面隐藏：用户可能在别的标签页刷课/跑代码，保持安静
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    const idleMs = Date.now() - lastActivityAt;
    const thresholdMs = idleMinutes * 60_000;
    if (idleMs < thresholdMs * RESTLESS_RATIO) {
      set({ phase: "active", nagMessage: null });
      return;
    }
    if (idleMs < thresholdMs) {
      set({ phase: "restless" });
      return;
    }
    if (!nagFired) {
      const message = NAG_MESSAGES[Math.floor(Math.random() * NAG_MESSAGES.length)];
      set({ phase: "nagging", nagMessage: message, nagFired: true });
      sound.play("petAlert");
      return;
    }
    if (get().phase !== "nagging") set({ phase: "nagging" });
  },

  dismissNag: () => {
    set({ nagMessage: null });
  },

  setEnabled: (value) => {
    set({ enabled: value });
    if (!value) {
      set({ phase: "off", nagMessage: null });
    } else {
      set({ phase: "active", nagMessage: null, nagFired: false, lastActivityAt: Date.now() });
    }
    void userRepo.setSetting(SETTING_KEYS.petEnabled, value).catch(() => undefined);
  },

  setWaitingMode: (value) => {
    set({ waitingMode: value });
    if (value) set({ phase: "waiting", nagMessage: null, nagFired: false });
  },

  setIdleMinutes: (minutes) => {
    const clamped = Math.min(120, Math.max(1, Math.round(minutes)));
    set({ idleMinutes: clamped });
    void userRepo.setSetting(SETTING_KEYS.petIdleMinutes, clamped).catch(() => undefined);
  },
}));