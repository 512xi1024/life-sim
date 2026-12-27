/**
 * 为WEI 领域类型定义（唯一数据契约来源）
 * 所有持久化数据结构都在此声明，Service / Repository / Store / UI 共用。
 */

export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string; // ISO 8601

/* ------------------------------ Task / Daily ------------------------------ */

export type TaskCategory =
  | "study"
  | "work"
  | "health"
  | "life"
  | "creative"
  | "other";

export type TaskStatus = "pending" | "completed";

export const TASK_CATEGORIES: TaskCategory[] = [
  "study",
  "work",
  "health",
  "life",
  "creative",
  "other",
];

export interface Task {
  id: string;
  title: string;
  description?: string;
  category: TaskCategory;
  dueDate?: ISODate;
  projectId?: string;
  templateId?: string;
  /** 完成后从哪个奖励套装抽取收藏品（套装定义见 domain/rewardSets） */
  rewardSetId?: string;
  status: TaskStatus;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface TaskLog {
  id: string;
  taskId: string;
  action: "completed" | "reopened";
  createdAt: ISODateTime;
}

/** 重复规则：daily 每天，weekly 按周几（0=周日），monthly 按月内日期 */
export type RepeatFrequency = "daily" | "weekly" | "monthly";

export interface RepeatRule {
  frequency: RepeatFrequency;
  /** 每周/每月的间隔，默认 1 */
  interval: number;
  /** weekly 使用：0-6，可多选 */
  weekdays?: number[];
  /** monthly 使用：1-31 */
  monthDay?: number;
  /** 重复结束日期（含），为空表示长期 */
  endDate?: ISODate;
}

export interface TaskTemplate {
  id: string;
  title: string;
  description?: string;
  category: TaskCategory;
  projectId?: string;
  /** 重复实例完成时同样发放该套装奖励 */
  rewardSetId?: string;
  repeat: RepeatRule;
  startDate: ISODate;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/** 某个模板在某一天只生成一个任务实例 */
export interface TaskOccurrence {
  id: string;
  templateId: string;
  date: ISODate;
  taskId: string;
}

/* -------------------------------- Projects -------------------------------- */

export type ProjectStatus = "active" | "paused" | "archived";

export interface Project {
  id: string;
  title: string;
  description: string;
  /** 封面：内置封面 key 或图片 dataURL */
  cover: string;
  themeColor: string;
  /** 长期项目绑定的奖励套装：每点亮一个探索节点，必定发放套装内下一件未拥有的收藏品 */
  rewardSetId?: string;
  status: ProjectStatus;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type ProjectNodeType =
  | "start"
  | "explore"
  | "experience"
  | "work"
  | "reflection";

export type ProjectNodeStatus = "unexplored" | "explored";

/** 节点坐标使用地图逻辑坐标系（MAP_WIDTH × MAP_HEIGHT） */
export interface ProjectNode {
  id: string;
  projectId: string;
  title: string;
  content?: string;
  type: ProjectNodeType;
  status: ProjectNodeStatus;
  positionX: number;
  positionY: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface ProjectNodeLink {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
}

/* --------------------------------- Moments -------------------------------- */

export interface Moment {
  id: string;
  title?: string;
  content?: string;
  mood?: string;
  location?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface MomentImage {
  id: string;
  momentId: string;
  fileId: string;
  sortOrder: number;
}

export interface Tag {
  id: string;
  name: string;
  createdAt: ISODateTime;
}

export interface MomentTag {
  momentId: string;
  tagId: string;
}

export interface MomentProject {
  momentId: string;
  projectId: string;
}

/** 图片 Blob 与业务数据分开保存 */
export interface StoredFile {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  createdAt: ISODateTime;
}

/* ------------------------------- Collectibles ------------------------------ */

export type CollectibleCategory =
  | "daily"
  | "interest"
  | "memory"
  | "friendship"
  | "special"
  | "furniture";

export interface CollectibleTemplate {
  id: string;
  name: string;
  category: CollectibleCategory;
  description: string;
  /** 已获得时展示的完整插画（内置 SVG 资源 key 或 dataURL） */
  imageUrl: string;
  /** 未获得时展示的剪影 */
  silhouetteUrl?: string;
  rarity?: string;
  unlockRuleId?: string;
  /** 可摆放的展示位类型（对应房间 slot.type） */
  displaySlots: string[];
  /** 卡片主色（可选，仅用于视觉） */
  accent?: string;
}

export type UnlockSourceType = "task" | "moment" | "project" | "manual";

export interface UserCollectible {
  id: string;
  templateId: string;
  obtainedAt: ISODateTime;
  sourceType: UnlockSourceType;
  sourceId?: string;
  /** 触发解锁的规则 id（手动获得时为空） */
  ruleId?: string;
  personalStory?: string;
  /**
   * 验证状态（修改1：解锁绑定真实专注）。
   * - 缺省 / "earned"：由真实番茄钟专注、生活瞬间或长期项目获得，正常计入图鉴。
   * - "pending"：来源任务被重新打开或删除后的「待验证」状态——仍展示、不删除（无惩罚），
   *   用户用番茄钟重新专注该任务即可恢复为 earned。
   */
  status?: "earned" | "pending";
  /** 触发本次获得的专注会话 id（番茄钟真实完成时写入，用于溯源） */
  focusSessionId?: string;
}

/**
 * 专注会话（修改1）：一次真实走完倒计时的番茄钟专注记录。
 * 任务系收藏品的解锁与掉落只认这张表——直接划掉任务不再产生任何奖励。
 * durationMs 支撑「专注越久越容易出好东西」的隐藏概率权重（不引入可见数值系统）。
 */
export interface FocusSession {
  id: string;
  /** 关联任务 id；自由专注（未绑定任务）为空字符串 */
  taskId: string;
  startedAt: ISODateTime;
  endedAt: ISODateTime;
  /** 专注时长（毫秒） */
  durationMs: number;
  /** 本轮对齐的长期目标（直接选择长期目标或它的节点时记录，仅用于溯源，不发额外奖励） */
  projectId?: string;
  /** 本轮对齐的长期目标下的节点 */
  nodeId?: string;
  /** 本轮目标的展示名（自由专注为空） */
  targetTitle?: string;
  /** 中途结束的专注：只计入今日分钟数，不算完成一轮、不发奖励、不推进解锁 */
  interrupted?: boolean;
}

export type UnlockRuleType =
  | "task_completion_count"
  | "task_specific_completion_count"
  | "moment_count"
  | "project_node_count"
  | "project_archived";

export interface UnlockRule {
  id: string;
  collectibleTemplateId: string;
  type: UnlockRuleType;
  targetValue?: number;
  /**
   * 过滤条件：
   * - task_completion_count / task_specific_completion_count: { category?, taskId? }
   * - moment_count: { tag? }
   * - project_node_count: { projectId? }
   * - project_archived: { projectId? }
   */
  filters?: Record<string, string>;
  enabled: boolean;
}

/* ---------------------------------- Notes ---------------------------------- */

/** 笔记本里的一页：房间里点击笔记本以书本形式翻开查看 */
export interface Note {
  id: string;
  title?: string;
  content: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/* ------------------------------- Reward Sets ------------------------------ */

/**
 * 系统内置奖励套装：自定义任务可以绑定一个套装，
 * 完成任务时按 templateIds 顺序发放下一个尚未拥有的收藏品。
 */
export interface RewardSet {
  id: string;
  name: string;
  /** 套装内收藏品模板 id，按发放顺序排列 */
  templateIds: string[];
  /** 套装主色（视觉用） */
  accent: string;
  /** 套装图标素材 key（artwork 场景素材表） */
  iconAssetKey: string;
}

/* ---------------------------------- Room ---------------------------------- */

/** 房间物品点击后打开的场景内浮层（而不是路由跳转） */
export type RoomLayerOverlay = "notebook" | "photowall" | "journal";

export type RoomSlotType = "wall" | "shelf" | "desk" | "floor" | "window";

export interface RoomSlot {
  id: string;
  /** 展示位可接受的收藏品 displaySlots 类型 */
  type: RoomSlotType;
  label: string;
  /** 逻辑坐标 1920×1080 */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RoomItem {
  id: string;
  slotId: string;
  collectibleId: string; // UserCollectible.id
  placedAt: ISODateTime;
  updatedAt: ISODateTime;
}

export type RoomLayerType =
  | "background"
  | "furniture"
  | "collectible"
  | "decoration";

export interface RoomLayer {
  id: string;
  type: RoomLayerType;
  /** 家具美术资源键；hotspot 热点层可省略（直接使用背景图中的家具） */
  assetKey?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  interactive: boolean;
  /** 家具点击后跳转的路由 */
  route?: string;
  /** 家具点击后打开的场景内浮层（与 route 二选一，overlay 优先） */
  overlay?: RoomLayerOverlay;
  /** 可替换：允许摆放收藏品 */
  replaceable?: boolean;
  /** 背景图里已有的家具热点：不渲染贴图，只显示可点击的高亮区域 */
  hotspot?: boolean;
  label?: string;
}

export interface SceneConfig {
  baseWidth: number;
  baseHeight: number;
  backgroundAssetKey: string;
  layers: RoomLayer[];
  slots: RoomSlot[];
}

/* ---------------------------------- Friends -------------------------------- */

export interface FriendRoomItem {
  slotId: string;
  templateId: string;
}

export interface FriendChallenge {
  title: string;
  description: string;
  progress: number;
  target: number;
}

export interface Friend {
  id: string;
  name: string;
  avatarColor: string;
  avatarEmoji: string;
  bio: string;
  statusText: string;
  interests: string[];
  roomItems: FriendRoomItem[];
  /** 是否是自己添加的好友（缺省为内置演示好友） */
  custom?: boolean;
  /** 联机好友码（如 MW-7K3Q）；缺省时由好友 id 推导 */
  friendCode?: string;
  /** 演示用在线状态；缺省时按好友码推导（联机为本地模拟，不连接真实服务器） */
  online?: boolean;
  challenge?: FriendChallenge;
}

export interface Message {
  id: string;
  friendId: string;
  from: "me" | "friend";
  content: string;
  /** 模拟赠送的纪念品模板 */
  giftTemplateId?: string;
  /** 来自好友的礼物是否已被收下 */
  giftClaimed?: boolean;
  createdAt: ISODateTime;
}

/* ------------------------------ User / Settings ---------------------------- */

export interface UserProfile {
  nickname: string;
  bio: string;
  avatarFileId?: string;
  interests: string[];
  updatedAt: ISODateTime;
}

export interface SettingEntry {
  key: string;
  value: unknown;
}

/* --------------------------------- Backup --------------------------------- */

export const BACKUP_FORMAT = "life-sim-backup";
export const BACKUP_VERSION = 1;
/** v3：新增 focusSessions 表（番茄钟真实专注会话），任务系解锁与掉落的唯一可信来源 */
export const DB_VERSION = 3;
export const MAP_WIDTH = 2000;
export const MAP_HEIGHT = 1200;
export const ROOM_BASE_WIDTH = 1920;
export const ROOM_BASE_HEIGHT = 1080;

export const TASK_CATEGORY_LABELS: Record<TaskCategory, string> = {
  study: "学习",
  work: "工作",
  health: "健康",
  life: "生活",
  creative: "创作",
  other: "其他",
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "进行中",
  paused: "已暂停",
  archived: "已归档",
};

export const NODE_TYPE_LABELS: Record<ProjectNodeType, string> = {
  start: "起点",
  explore: "探索",
  experience: "体验",
  work: "实践",
  reflection: "反思",
};

export const COLLECTIBLE_CATEGORY_LABELS: Record<CollectibleCategory, string> = {
  daily: "日常",
  interest: "兴趣",
  memory: "回忆",
  friendship: "友谊",
  special: "特别",
  furniture: "家具",
};

export const ROOM_SLOT_TYPE_LABELS: Record<RoomSlotType, string> = {
  wall: "墙面",
  shelf: "书架",
  desk: "书桌",
  floor: "地面",
  window: "窗台",
};

export const MOOD_OPTIONS = [
  { value: "happy", label: "开心", emoji: "😊" },
  { value: "calm", label: "平静", emoji: "🌿" },
  { value: "excited", label: "兴奋", emoji: "✨" },
  { value: "tired", label: "疲惫", emoji: "😪" },
  { value: "sad", label: "难过", emoji: "🌧️" },
  { value: "grateful", label: "感恩", emoji: "🫶" },
] as const;