import { create } from "zustand";
import { errorMessage } from "../domain/errors";
import { friendService, type GiftResult } from "../services/friendService";
import type { Friend, Message } from "../types";

interface FriendState {
  friends: Friend[];
  currentFriend: Friend | null;
  messages: Message[];
  loading: boolean;
  messagesLoading: boolean;
  error: string | null;
  loadFriends: () => Promise<void>;
  loadFriend: (id: string) => Promise<void>;
  refreshMessages: (friendId: string) => Promise<void>;
  postMessage: (friendId: string, content: string) => Promise<void>;
  claimGift: (messageId: string) => Promise<GiftResult>;
  sendGift: (friendId: string, templateId: string) => Promise<GiftResult>;
  deleteOwnMessage: (messageId: string) => Promise<void>;
}

export const useFriendStore = create<FriendState>((set, get) => ({
  friends: [],
  currentFriend: null,
  messages: [],
  loading: false,
  messagesLoading: false,
  error: null,

  loadFriends: async () => {
    set({ loading: true, error: null });
    try {
      const friends = await friendService.getFriends();
      set({ friends, loading: false });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
    }
  },

  loadFriend: async (id) => {
    set({ messagesLoading: true, error: null, currentFriend: null, messages: [] });
    try {
      const friend = await friendService.getFriend(id);
      if (!friend) {
        set({ currentFriend: null, messages: [], messagesLoading: false });
        return;
      }
      const messages = await friendService.getMessages(id);
      set({ currentFriend: friend, messages, messagesLoading: false });
    } catch (error) {
      set({ messagesLoading: false, error: errorMessage(error) });
    }
  },

  refreshMessages: async (friendId) => {
    try {
      const messages = await friendService.getMessages(friendId);
      set({ messages });
    } catch (error) {
      set({ error: errorMessage(error) });
    }
  },

  postMessage: async (friendId, content) => {
    await friendService.postMessage(friendId, content);
    await get().refreshMessages(friendId);
  },

  claimGift: async (messageId) => {
    const result = await friendService.claimGift(messageId);
    const friendId = result.message?.friendId ?? get().currentFriend?.id;
    if (friendId) await get().refreshMessages(friendId);
    return result;
  },

  sendGift: async (friendId, templateId) => {
    const result = await friendService.sendGift(friendId, templateId);
    await get().refreshMessages(friendId);
    return result;
  },

  deleteOwnMessage: async (messageId) => {
    await friendService.deleteOwnMessage(messageId);
    const friendId = get().currentFriend?.id;
    if (friendId) await get().refreshMessages(friendId);
  },
}));
