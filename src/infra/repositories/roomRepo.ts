import { getDb } from "../db";
import type { RoomItem } from "../../types";

export const roomRepo = {
  async listItems(): Promise<RoomItem[]> {
    return getDb().roomItems.toArray();
  },
  async getItem(id: string): Promise<RoomItem | undefined> {
    return getDb().roomItems.get(id);
  },
  async getItemBySlot(slotId: string): Promise<RoomItem | undefined> {
    return getDb().roomItems.where("slotId").equals(slotId).first();
  },
  async getItemByCollectible(collectibleId: string): Promise<RoomItem | undefined> {
    return getDb().roomItems.where("collectibleId").equals(collectibleId).first();
  },
  async addItem(item: RoomItem): Promise<void> {
    await getDb().roomItems.add(item);
  },
  async putItem(item: RoomItem): Promise<void> {
    await getDb().roomItems.put(item);
  },
  async deleteItem(id: string): Promise<void> {
    await getDb().roomItems.delete(id);
  },
  async deleteBySlot(slotId: string): Promise<void> {
    await getDb().roomItems.where("slotId").equals(slotId).delete();
  },
  async deleteByCollectible(collectibleId: string): Promise<void> {
    await getDb().roomItems.where("collectibleId").equals(collectibleId).delete();
  },
};
