/**
 * 线上自习室（demo 版）。
 *
 * 不做完整版的跨设备联机：用 BroadcastChannel 实现同一浏览器内
 * 跨标签页的实时同步（开两个标签页就能看到彼此），自习伙伴由本地
 * 模拟（bots，形象复用好友小满/阿舟/木木，保持世界观一致）。
 * 以后接真后端时，只需把 STUDY_CHANNEL 的收发换成 WebSocket。
 */

export interface StudyBotDef {
  name: string;
  emoji: string;
  color: string;
}

export interface StudyRoomDef {
  id: string;
  name: string;
  description: string;
  accent: string;
  bots: StudyBotDef[];
}

export const STUDY_ROOMS: StudyRoomDef[] = [
  {
    id: "night",
    name: "深夜自习室",
    description: "台灯亮着，只听见笔尖和纸面的声音。",
    accent: "#5B7BA6",
    bots: [
      { name: "阿舟", emoji: "🛶", color: "#8C9BB5" },
      { name: "木木", emoji: "🌿", color: "#A8B99D" },
    ],
  },
  {
    id: "morning",
    name: "清晨书桌",
    description: "一杯温水、一页书，把今天慢慢打开。",
    accent: "#D9A66A",
    bots: [{ name: "小满", emoji: "🌻", color: "#D8A68B" }],
  },
  {
    id: "library",
    name: "图书馆静音区",
    description: "无声区，只有笔尖沙沙和偶尔的翻书声。",
    accent: "#6C7864",
    bots: [
      { name: "小满", emoji: "🌻", color: "#D8A68B" },
      { name: "阿舟", emoji: "🛶", color: "#8C9BB5" },
      { name: "木木", emoji: "🌿", color: "#A8B99D" },
    ],
  },
];

export type ParticipantState = "focusing" | "resting" | "idle";

export interface Participant {
  id: string;
  name: string;
  emoji: string;
  color: string;
  isSelf: boolean;
  isBot: boolean;
  focusMinutes: number;
  state: ParticipantState;
}

export interface CheerEvent {
  id: string;
  name: string;
  emoji: string;
  /** 附带的鼓励语（没有则显示默认的「送来一颗加油星！」） */
  text?: string;
  /** 来源：自己 / AI 伙伴 / 同窗，用于加油墙区分头像与样式 */
  role?: "self" | "ai" | "friend";
}

/** 可以发出的应援表情 */
export const CHEER_EMOJIS = ["👏", "🌟", "💪", "☕", "📚"];

/* ----------------------------- 本轮学习目标 ----------------------------- */

export type StudyTargetKind = "free" | "task" | "project" | "node";

export interface StudyTarget {
  kind: StudyTargetKind;
  /** free 为空字符串；task=任务 id；project=项目 id；node=节点 id */
  id: string;
  title: string;
  /** 选择的是长期目标下的节点时，记录它所属的长期目标标题 */
  parentTitle?: string;
  /** 选择节点时一并记录所属长期目标 id，便于专注记录溯源 */
  projectId?: string;
}

export const FREE_TARGET: StudyTarget = { kind: "free", id: "", title: "自由专注" };

export const STUDY_TARGET_KIND_LABELS: Record<StudyTargetKind, string> = {
  free: "自由专注",
  task: "今日任务",
  project: "长期目标",
  node: "长期目标 · 小目标",
};

/** 加油/鼓励语池：AI 伙伴与同窗随机抽取 */
export const STUDY_CHEER_LINES: string[] = [
  "你已经坐下来了，这就是最难的一步。",
  "慢一点也没关系，稳住自己的节奏就好。",
  "分心了也没关系，回来就好，我在这里陪你。",
  "这一小段专注，会变成以后的光。",
  "每一页书，都是通往魔法世界的一级台阶。",
  "累了就喝口水，伸个懒腰，再继续。",
  "你不需要一次做对所有事，只要完成眼前这一件。",
  "安静地努力，也是一种很厉害的魔法。",
  "熬过这锅魔药，你就会变强一点点。",
  "你专注的样子，真的很了不起。",
  "把注意力收回来，这一刻只属于你。",
  "一步一步来，你已经在路上了。",
  "完成比完美重要，先写下去再说。",
  "今天也在认真生活，值得被好好夸一夸。",
  "我就在旁边，不吵你，需要就看看我。",
  "别怕慢，怕的是停下；你还在走，就很好。",
];

/** 从语池里随机抽一句鼓励语；传入自定义语池时优先使用自定义语池 */
export function pickCheerLine(pool: string[] = STUDY_CHEER_LINES, random: number = Math.random()): string {
  const source = pool.length > 0 ? pool : STUDY_CHEER_LINES;
  const index = Math.floor(Math.max(0, Math.min(0.999999, random)) * source.length);
  return source[index] ?? source[0] ?? "";
}

/* ------------------------- BroadcastChannel 协议 ------------------------- */

export const STUDY_CHANNEL_NAME = "life-sim-study-room";
/** 心跳间隔（毫秒） */
export const PEER_HEARTBEAT_MS = 4_000;
/** 超过此时长没心跳的对视 peer 会被移除 */
export const PEER_TIMEOUT_MS = 12_000;
/** bots 的模拟节拍（毫秒）：demo 节奏，比真实时间快一点显得有生气 */
export const BOT_TICK_MS = 20_000;

export type StudyMessage =
  | { type: "hello"; peer: { id: string; name: string; emoji: string; color: string; room: string; focusMinutes: number; state: ParticipantState } }
  | { type: "state"; peer: { id: string; room: string; focusMinutes: number; state: ParticipantState } }
  | { type: "bye"; peer: { id: string } }
  | { type: "cheer"; peer: { id: string; name: string; emoji: string; text?: string } };

/* --------------------------- bots 模拟（纯函数） --------------------------- */

export interface BotSimState {
  focusMinutes: number;
  state: ParticipantState;
  restTicksLeft: number;
}

/**
 * 推进一个 bot 一步（由页面 interval 驱动，泛型保留调用方的额外字段）：
 * - 休息中：倒数休息节拍，休息结束回到专注；
 * - 专注中：小概率（random < 0.06）进入休息（6 拍 ≈ 2 分钟），否则专注分钟 +1。
 */
export function simulateBotTick<T extends BotSimState>(bot: T, random: number): T {
  if (bot.state === "resting") {
    const restTicksLeft = bot.restTicksLeft - 1;
    if (restTicksLeft <= 0) return { ...bot, state: "focusing", restTicksLeft: 0 };
    return { ...bot, restTicksLeft };
  }
  if (random < 0.06) return { ...bot, state: "resting", restTicksLeft: 6 };
  return { ...bot, focusMinutes: bot.focusMinutes + 1, state: "focusing", restTicksLeft: 0 };
}

/** bot 初始专注分钟（演示用：给一个错开的起点，避免所有人都是 0） */
export function initialBotFocus(index: number): number {
  return 8 + index * 7;
}