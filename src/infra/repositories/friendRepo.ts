import { getDb } from "../db";
import type { Friend, Message } from "../../types";

export const friendRepo = {
  async listFriends(): Promise<Friend[]> {
    return getDb().friends.toArray();
  },
  async getFriend(id: string): Promise<Friend | undefined> {
    return getDb().friends.get(id);
  },
  async putFriend(friend: Friend): Promise<void> {
    await getDb().friends.put(friend);
  },
  async deleteFriend(id: string): Promise<void> {
    await getDb().friends.delete(id);
  },
  async deleteMessagesByFriend(friendId: string): Promise<void> {
    await getDb().messages.where("friendId").equals(friendId).delete();
  },
  async listMessages(friendId?: string): Promise<Message[]> {
    const rows = friendId
      ? await getDb().messages.where("friendId").equals(friendId).toArray()
      : await getDb().messages.toArray();
    return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },
  async addMessage(message: Message): Promise<void> {
    await getDb().messages.add(message);
  },
  async putMessage(message: Message): Promise<void> {
    await getDb().messages.put(message);
  },
  async deleteMessage(id: string): Promise<void> {
    await getDb().messages.delete(id);
  },
};
