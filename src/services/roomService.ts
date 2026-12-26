import { AppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import { getSlot } from "../domain/scene";
import { getDb } from "../infra/db";
import { collectionRepo } from "../infra/repositories/collectionRepo";
import { roomRepo } from "../infra/repositories/roomRepo";
import type { RoomItem } from "../types";
import { ROOM_SLOT_TYPE_LABELS } from "../types";

export interface PlaceRoomItemInput {
  slotId: string;
  collectibleId: string;
}

export interface UpdateRoomItemInput {
  slotId?: string;
  collectibleId?: string;
}

function wrapStorage(error: unknown, message: string): never {
  if (error instanceof AppError) throw error;
  throw new AppError("STORAGE_ERROR", message, error);
}

export const roomService = {
  async getRoomItems(): Promise<RoomItem[]> {
    return roomRepo.listItems();
  },

  /**
   * 把已获得的收藏品放到展示位：
   * - 未获得 / 不匹配展示位类型 → 明确报错
   * - 同一收藏品只保留一个位置；同一展示位只放一件（自动替换并保存新关系）
   * - 被替换或移动不会删除收藏品本身
   */
  async placeItem(data: PlaceRoomItemInput): Promise<void> {
    const database = getDb();
    try {
      await database.transaction(
        "rw",
        [database.roomItems, database.userCollectibles, database.collectibleTemplates],
        async () => {
        const slot = getSlot(data.slotId);
        if (!slot) throw new AppError("VALIDATION_ERROR", "展示位不存在");
        const owned = await collectionRepo.getUserCollectible(data.collectibleId);
        if (!owned) throw new AppError("NOT_OBTAINED", "尚未获得这件收藏品，不能摆放");
        const template = await collectionRepo.getTemplate(owned.templateId);
        if (!template) throw new AppError("NOT_FOUND", "收藏品模板不存在");
        if (!template.displaySlots.includes(slot.type)) {
          throw new AppError(
            "SLOT_MISMATCH",
            `「${template.name}」不能摆在${ROOM_SLOT_TYPE_LABELS[slot.type]}上，适合：${template.displaySlots
              .map((t) => ROOM_SLOT_TYPE_LABELS[t as keyof typeof ROOM_SLOT_TYPE_LABELS] ?? t)
              .join("、")}`,
          );
        }
        const now = nowIso();
        const byCollectible = await roomRepo.getItemByCollectible(data.collectibleId);
        const bySlot = await roomRepo.getItemBySlot(data.slotId);
        if (byCollectible) await roomRepo.deleteItem(byCollectible.id);
        if (bySlot && bySlot.id !== byCollectible?.id) await roomRepo.deleteItem(bySlot.id);
        const item: RoomItem = {
          id: bySlot && bySlot.id === byCollectible?.id ? bySlot.id : createId("room"),
          slotId: data.slotId,
          collectibleId: data.collectibleId,
          placedAt: byCollectible?.placedAt ?? now,
          updatedAt: now,
        };
        await roomRepo.putItem(item);
      });
    } catch (error) {
      wrapStorage(error, "摆放收藏品失败");
    }
  },

  /** 收回展示位上的物品（收藏品仍保留在图鉴中） */
  async removeItem(slotId: string): Promise<void> {
    try {
      await roomRepo.deleteBySlot(slotId);
    } catch (error) {
      wrapStorage(error, "收回收藏品失败");
    }
  },

  async removeItemByCollectible(collectibleId: string): Promise<void> {
    try {
      await roomRepo.deleteByCollectible(collectibleId);
    } catch (error) {
      wrapStorage(error, "收回收藏品失败");
    }
  },

  async updateRoomItem(id: string, data: UpdateRoomItemInput): Promise<void> {
    const existing = await roomRepo.getItem(id);
    if (!existing) throw new AppError("NOT_FOUND", "房间摆放记录不存在");
    await roomService.placeItem({
      slotId: data.slotId ?? existing.slotId,
      collectibleId: data.collectibleId ?? existing.collectibleId,
    });
  },
};
