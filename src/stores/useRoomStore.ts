import { create } from "zustand";
import { errorMessage } from "../domain/errors";
import { roomService, type RoomLayoutEntry } from "../services/roomService";
import type { RoomItem } from "../types";

interface RoomState {
  items: RoomItem[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
  load: () => Promise<void>;
  placeItem: (slotId: string, collectibleId: string) => Promise<void>;
  removeItem: (slotId: string) => Promise<void>;
  removeByCollectible: (collectibleId: string) => Promise<void>;
  /** 整份保存布置浮层的草稿（未保存退出不会调用） */
  saveLayout: (entries: RoomLayoutEntry[]) => Promise<void>;
}

export const useRoomStore = create<RoomState>((set) => ({
  items: [],
  loading: false,
  loaded: false,
  error: null,

  load: async () => {
    set({ loading: true, error: null });
    try {
      const items = await roomService.getRoomItems();
      set({ items, loading: false, loaded: true });
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
    }
  },

  placeItem: async (slotId, collectibleId) => {
    await roomService.placeItem({ slotId, collectibleId });
    const items = await roomService.getRoomItems();
    set({ items, loaded: true, error: null });
  },

  removeItem: async (slotId) => {
    await roomService.removeItem(slotId);
    const items = await roomService.getRoomItems();
    set({ items, loaded: true, error: null });
  },

  removeByCollectible: async (collectibleId) => {
    await roomService.removeItemByCollectible(collectibleId);
    const items = await roomService.getRoomItems();
    set({ items, loaded: true, error: null });
  },

  saveLayout: async (entries) => {
    await roomService.saveLayout(entries);
    const items = await roomService.getRoomItems();
    set({ items, loaded: true, error: null });
  },
}));
