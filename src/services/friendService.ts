import { AppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import { getDb } from "../infra/db";
import { collectionRepo } from "../infra/repositories/collectionRepo";
import { friendRepo } from "../infra/repositories/friendRepo";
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

export const friendService = {
  async getFriends(): Promise<Friend[]> {
    return friendRepo.listFriends();
  },

  async getFriend(id: string): Promise<Friend | null> {
    return (await friendRepo.getFriend(id)) ?? null;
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
