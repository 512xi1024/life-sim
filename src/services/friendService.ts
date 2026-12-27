import { AppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import { getDb } from "../infra/db";
import { collectionRepo } from "../infra/repositories/collectionRepo";
import { friendRepo } from "../infra/repositories/friendRepo";
import { SETTING_KEYS, userRepo } from "../infra/repositories/userRepo";
import { friendInputSchema, parseWithSchema, type FriendInput } from "../domain/schemas";
import type { CollectibleTemplate, Friend, Message, UserCollectible } from "../types";
import { collectionService } from "./collectionService";

export interface GiftResult {
  message?: Message;
  template: CollectibleTemplate;
  /** 本次交互是否新获得该收藏品（已拥有则为 false） */
  granted: boolean;
  collectible?: UserCollectible;
}

/* --------------------- 联机好友（演示模拟，不连接真实服务器） --------------------- */

const FRIEND_CODE_PREFIX = "MW-";
/** 好友码字母表：去掉容易看错的 0/O/1/I/L */
const FRIEND_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const FRIEND_CODE_RE = /^MW-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/;
export const FRIEND_AVATAR_EMOJIS = ["🌻", "🌿", "🛶", "🍀", "🐱", "🐰", "🦊", "🐻", "🌙", "✨", "🍓", "☕", "🎨", "📚", "🎧", "🌱"];
export const FRIEND_AVATAR_COLORS = ["#D8A68B", "#8C9BB5", "#A8B99D", "#D9B25F", "#B98B7A", "#8FA3B0", "#C58BA6", "#7FA8A0"];
const FRIEND_EMOJI_POOL = FRIEND_AVATAR_EMOJIS;
const FRIEND_COLOR_POOL = FRIEND_AVATAR_COLORS;

/** 内置演示好友的默认在线状态（旧数据没有 online 字段时使用） */
const BUILTIN_ONLINE: Record<string, boolean> = {
  friend_lin: true,
  friend_zhou: false,
  friend_mumu: true,
};

export interface OnlinePlayerProfile {
  code: string;
  name: string;
  avatarEmoji: string;
  avatarColor: string;
  statusText: string;
  bio: string;
  interests: string[];
}

/** 推荐旅人：演示用的「在线玩家」，点一下就能发好友申请（无需真实联机） */
export const RECOMMENDED_PLAYERS: OnlinePlayerProfile[] = [
  {
    code: "MW-2F7K",
    name: "阿栗",
    avatarEmoji: "🍂",
    avatarColor: "#D9B25F",
    statusText: "在自习室画稿",
    bio: "插画系旅人，偷偷在草稿本背面写菜谱。",
    interests: ["插画", "热可可", "散步"],
  },
  {
    code: "MW-9C4N",
    name: "晚风",
    avatarEmoji: "🌙",
    avatarColor: "#8C9BB5",
    statusText: "刚背完一页单词",
    bio: "喜欢在夜里练琴，正在收集十一点半的月亮。",
    interests: ["练琴", "夜跑", "观星"],
  },
  {
    code: "MW-6D8P",
    name: "松松",
    avatarEmoji: "🐿️",
    avatarColor: "#A8B99D",
    statusText: "在整理书桌",
    bio: "整理控，书桌上永远留着一杯温水。",
    interests: ["收纳", "阅读", "咖啡"],
  },
];

export interface OnlinePlayerPreview {
  /** 规范化后的好友码 */
  code: string;
  /** 找到的玩家资料；输入自己的好友码时为 null */
  player: OnlinePlayerProfile | null;
  /** 是否输入了自己的好友码 */
  isSelf: boolean;
  /** 是否已经在好友列表里 */
  alreadyFriend: boolean;
}

function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function codeCharsFromNumber(value: number): string {
  let rest = value;
  let out = "";
  for (let i = 0; i < 4; i += 1) {
    out += FRIEND_CODE_ALPHABET[rest % FRIEND_CODE_ALPHABET.length];
    rest = Math.floor(rest / FRIEND_CODE_ALPHABET.length);
  }
  return out;
}

/** 好友的好友码：优先用保存的码，否则由 id 稳定推导 */
export function friendCodeOf(friend: Pick<Friend, "id" | "friendCode">): string {
  if (friend.friendCode && FRIEND_CODE_RE.test(friend.friendCode)) return friend.friendCode;
  return `${FRIEND_CODE_PREFIX}${codeCharsFromNumber(hashText(friend.id))}`;
}

/** 演示用在线状态：优先用保存的 online，其次内置好友默认值，最后按好友码推导 */
export function isFriendOnline(friend: Pick<Friend, "id" | "friendCode" | "online">): boolean {
  if (typeof friend.online === "boolean") return friend.online;
  if (friend.id in BUILTIN_ONLINE) return BUILTIN_ONLINE[friend.id];
  return hashText(friendCodeOf(friend)) % 4 !== 0;
}

/** 规范化输入的好友码：忽略大小写与横线/空格，补上 MW- 前缀并校验格式 */
export function normalizeFriendCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = cleaned.startsWith("MW") ? cleaned.slice(2) : cleaned;
  const code = `${FRIEND_CODE_PREFIX}${body}`;
  if (!FRIEND_CODE_RE.test(code)) {
    throw new AppError("VALIDATION_ERROR", "好友码格式不太对，试试像 MW-7K3Q 这样的 4 位码");
  }
  return code;
}

/** 未知好友码：模拟生成一位「循着好友码找来的旅人」 */
function synthesizePlayer(code: string): OnlinePlayerProfile {
  const body = code.slice(FRIEND_CODE_PREFIX.length);
  const hash = hashText(code);
  return {
    code,
    name: `旅人·${body}`,
    avatarEmoji: FRIEND_EMOJI_POOL[hash % FRIEND_EMOJI_POOL.length],
    avatarColor: FRIEND_COLOR_POOL[(hash >>> 3) % FRIEND_COLOR_POOL.length],
    statusText: "刚加完好友",
    bio: "握着好友码来敲门的旅行者，喜欢收集路边的小石头和晚霞。",
    interests: ["旅行", "收集"],
  };
}

export const friendService = {
  async getFriends(): Promise<Friend[]> {
    return friendRepo.listFriends();
  },

  async getFriend(id: string): Promise<Friend | null> {
    return (await friendRepo.getFriend(id)) ?? null;
  },

  /** 自己的好友码：首次调用生成并保存在 settings（演示版不联网） */
  async getMyFriendCode(): Promise<string> {
    const existing = await userRepo.getSetting<string>(SETTING_KEYS.friendCode);
    if (typeof existing === "string" && FRIEND_CODE_RE.test(existing)) return existing;
    const random = new Uint8Array(4);
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      crypto.getRandomValues(random);
    } else {
      for (let i = 0; i < 4; i += 1) random[i] = Math.floor(Math.random() * 256);
    }
    const body = Array.from(random, (value) => FRIEND_CODE_ALPHABET[value % FRIEND_CODE_ALPHABET.length]).join("");
    const code = `${FRIEND_CODE_PREFIX}${body}`;
    await userRepo.setSetting(SETTING_KEYS.friendCode, code);
    return code;
  },

  /** 模拟「联机查找」：按好友码找到玩家；未知码会生成一位旅人（演示版不联网） */
  async searchOnlinePlayer(rawCode: string): Promise<OnlinePlayerPreview> {
    const code = normalizeFriendCode(rawCode);
    const myCode = await friendService.getMyFriendCode();
    if (code === myCode) return { code, player: null, isSelf: true, alreadyFriend: false };

    const friends = await friendRepo.listFriends();
    const existing = friends.find((f) => friendCodeOf(f) === code);
    if (existing) {
      return {
        code,
        isSelf: false,
        alreadyFriend: true,
        player: {
          code,
          name: existing.name,
          avatarEmoji: existing.avatarEmoji,
          avatarColor: existing.avatarColor,
          statusText: existing.statusText,
          bio: existing.bio,
          interests: existing.interests,
        },
      };
    }

    const recommended = RECOMMENDED_PLAYERS.find((p) => p.code === code);
    return { code, player: recommended ?? synthesizePlayer(code), isSelf: false, alreadyFriend: false };
  },

  /** 模拟「发送好友申请 → 对方通过」：直接加为联机好友，并留一条欢迎留言 */
  async addOnlineFriend(rawCode: string): Promise<Friend> {
    const preview = await friendService.searchOnlinePlayer(rawCode);
    if (preview.isSelf) throw new AppError("VALIDATION_ERROR", "这是你自己的好友码，发给朋友来加你吧");
    if (preview.alreadyFriend) throw new AppError("CONFLICT", "你们已经是好友了");
    const player = preview.player ?? synthesizePlayer(preview.code);
    const data = parseWithSchema(friendInputSchema, {
      name: player.name,
      avatarEmoji: player.avatarEmoji,
      avatarColor: player.avatarColor,
      statusText: player.statusText,
      bio: player.bio,
      interests: player.interests,
    });
    const existing = await friendRepo.listFriends();
    if (existing.some((f) => f.name.trim().toLowerCase() === data.name.toLowerCase())) {
      throw new AppError("CONFLICT", `已经有一位叫「${data.name}」的好友了`);
    }
    const friend: Friend = {
      id: createId("friend"),
      name: data.name,
      avatarColor: data.avatarColor,
      avatarEmoji: data.avatarEmoji,
      bio: data.bio,
      statusText: data.statusText || "今天也在慢慢生活",
      interests: data.interests,
      roomItems: [],
      custom: true,
      friendCode: preview.code,
      online: true,
    };
    await friendRepo.putFriend(friend);
    await friendRepo.addMessage({
      id: createId("msg"),
      friendId: friend.id,
      from: "friend",
      content: `嗨，我是${friend.name}！顺着好友码找到你啦，以后一起去自习室吧～`,
      createdAt: nowIso(),
    });
    return friend;
  },

  /** 添加一位自己的好友（本地好友资料），并自动生成一条欢迎留言 */
  async createFriend(input: FriendInput): Promise<Friend> {
    const data = parseWithSchema(friendInputSchema, input);
    const existing = await friendRepo.listFriends();
    if (existing.some((f) => f.name.trim().toLowerCase() === data.name.toLowerCase())) {
      throw new AppError("CONFLICT", `已经有一位叫「${data.name}」的好友了，换个称呼吧`);
    }
    const friend: Friend = {
      id: createId("friend"),
      name: data.name,
      avatarColor: data.avatarColor,
      avatarEmoji: data.avatarEmoji,
      bio: data.bio,
      statusText: data.statusText || "今天也在慢慢生活",
      interests: data.interests,
      roomItems: [],
      custom: true,
    };
    await friendRepo.putFriend(friend);
    await friendRepo.addMessage({
      id: createId("msg"),
      friendId: friend.id,
      from: "friend",
      content: `嗨，我是${friend.name}！很高兴认识你，常来我的小屋坐坐吧～`,
      createdAt: nowIso(),
    });
    return friend;
  },

  /** 编辑好友资料（保留好友的房间陈列、挑战与留言） */
  async updateFriend(id: string, input: FriendInput): Promise<Friend> {
    const existing = await friendRepo.getFriend(id);
    if (!existing) throw new AppError("NOT_FOUND", "好友不存在");
    const data = parseWithSchema(friendInputSchema, input);
    const others = await friendRepo.listFriends();
    if (others.some((f) => f.id !== id && f.name.trim().toLowerCase() === data.name.toLowerCase())) {
      throw new AppError("CONFLICT", `已经有一位叫「${data.name}」的好友了，换个称呼吧`);
    }
    const updated: Friend = {
      ...existing,
      name: data.name,
      avatarColor: data.avatarColor,
      avatarEmoji: data.avatarEmoji,
      bio: data.bio,
      statusText: data.statusText,
      interests: data.interests,
    };
    await friendRepo.putFriend(updated);
    return updated;
  },

  /** 删除好友及其全部留言（同一次事务，收藏与房间布置不受影响） */
  async deleteFriend(id: string): Promise<void> {
    const existing = await friendRepo.getFriend(id);
    if (!existing) throw new AppError("NOT_FOUND", "好友不存在");
    const database = getDb();
    await database.transaction("rw", [database.friends, database.messages], async () => {
      await friendRepo.deleteMessagesByFriend(id);
      await friendRepo.deleteFriend(id);
    });
  },

  async getMessages(friendId: string): Promise<Message[]> {
    return friendRepo.listMessages(friendId);
  },

  async postMessage(friendId: string, content: string): Promise<Message> {
    const friend = await friendRepo.getFriend(friendId);
    if (!friend) throw new AppError("NOT_FOUND", "好友不存在");
    const text = content.trim();
    if (!text) throw new AppError("VALIDATION_ERROR", "留言内容不能为空");
    if (text.length > 200) throw new AppError("VALIDATION_ERROR", "留言不能超过 200 个字符");
    const message: Message = {
      id: createId("msg"),
      friendId,
      from: "me",
      content: text,
      createdAt: nowIso(),
    };
    await friendRepo.addMessage(message);
    return message;
  },

  /** 收下好友留言里附带的纪念品（模拟交互，记录为 manual 来源） */
  async claimGift(messageId: string): Promise<GiftResult> {
    const messages = await friendRepo.listMessages();
    const message = messages.find((m) => m.id === messageId);
    if (!message || !message.giftTemplateId) {
      throw new AppError("NOT_FOUND", "这份礼物不存在");
    }
    if (message.from !== "friend") {
      throw new AppError("VALIDATION_ERROR", "只能收下好友送出的礼物");
    }
    if (message.giftClaimed) {
      throw new AppError("CONFLICT", "这份礼物已经收下过了");
    }
    const template = await collectionRepo.getTemplate(message.giftTemplateId);
    if (!template) throw new AppError("NOT_FOUND", "礼物对应的收藏品不存在");

    const existing = await collectionRepo.getUserCollectibleByTemplate(template.id);
    const updatedMessage: Message = { ...message, giftClaimed: true };
    await friendRepo.putMessage(updatedMessage);
    if (existing) {
      return { template, granted: false, collectible: existing, message: updatedMessage };
    }
    const collectible = await collectionService.obtainCollectible(template.id, {
      sourceType: "manual",
      sourceId: message.friendId,
    });
    return { template, granted: true, collectible, message: updatedMessage };
  },

  /** 赠送纪念品（模拟）：记录留言；友谊类纪念品会同步进入自己的收藏 */
  async sendGift(friendId: string, templateId: string): Promise<GiftResult> {
    const [friend, template] = await Promise.all([
      friendRepo.getFriend(friendId),
      collectionRepo.getTemplate(templateId),
    ]);
    if (!friend) throw new AppError("NOT_FOUND", "好友不存在");
    if (!template) throw new AppError("NOT_FOUND", "纪念品不存在");
    if (template.category !== "friendship") {
      throw new AppError("VALIDATION_ERROR", "只能赠送友谊类纪念品");
    }
    const message: Message = {
      id: createId("msg"),
      friendId,
      from: "me",
      content: `赠送给${friend.name}一份「${template.name}」`,
      giftTemplateId: templateId,
      createdAt: nowIso(),
    };
    const existing = await collectionRepo.getUserCollectibleByTemplate(templateId);
    const updatedMessage: Message = { ...message, giftClaimed: Boolean(existing) };
    await friendRepo.addMessage(updatedMessage);
    if (existing) {
      return { template, granted: false, collectible: existing, message: updatedMessage };
    }
    const collectible = await collectionService.obtainCollectible(templateId, {
      sourceType: "manual",
      sourceId: friendId,
    });
    return { template, granted: true, collectible, message: updatedMessage };
  },

  /** 删除自己发出的留言（模拟好友留言保留） */
  async deleteOwnMessage(messageId: string): Promise<void> {
    const messages = await friendRepo.listMessages();
    const message = messages.find((m) => m.id === messageId);
    if (!message) throw new AppError("NOT_FOUND", "留言不存在或已被删除");
    if (message.from !== "me") throw new AppError("CONFLICT", "只能删除自己写的留言");
    await getDb().messages.delete(messageId);
  },

  /** 某好友的友谊类纪念品列表（赠送面板使用） */
  async listFriendshipGifts(): Promise<CollectibleTemplate[]> {
    const templates = await collectionRepo.listTemplates();
    return templates.filter((t) => t.category === "friendship");
  },
};
