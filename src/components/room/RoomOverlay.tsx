import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { isTopTrap, useFocusTrap } from "../../hooks/useFocusTrap";
import { useCollectionStore } from "../../stores/useCollectionStore";
import { useRoomStore } from "../../stores/useRoomStore";
import type { RoomSlot } from "../../types";
import { SlotPickerModal } from "../collection/SlotPickerModal";
import { RoomScene, type PlacedRoomEntry } from "./RoomScene";

/**
 * 「布置房间」浮层：全屏展示 2D 分层房间，点击空展示位摆放收藏品、
 * 点击已摆放的可替换 / 移动。摆放数据来自 roomItems 表，立即保存。
 */
export function RoomOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const roomItems = useRoomStore((s) => s.items);
  const owned = useCollectionStore((s) => s.owned);
  const templates = useCollectionStore((s) => s.templates);
  const [pickerSlot, setPickerSlot] = useState<RoomSlot | null>(null);
  const trapRef = useFocusTrap<HTMLDivElement>(open);

  useEffect(() => {
    if (!open) return;
    void useRoomStore.getState().load();
    void useCollectionStore.getState().load();
  }, [open]);

  // Esc 退出布置房间；收藏品选择弹窗在最上层时，Esc 交给弹窗自己关闭
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (pickerSlot !== null || !isTopTrap(trapRef.current)) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pickerSlot, onClose, trapRef]);

  const placed = useMemo<PlacedRoomEntry[]>(() => {
    const templateMap = new Map(templates.map((t) => [t.id, t]));
    const ownedMap = new Map(owned.map((o) => [o.id, o]));
    const result: PlacedRoomEntry[] = [];
    for (const item of roomItems) {
      const uc = ownedMap.get(item.collectibleId);
      const template = uc ? templateMap.get(uc.templateId) : undefined;
      if (!template) continue;
      result.push({
        slotId: item.slotId,
        templateId: template.id,
        name: template.name,
        imageUrl: template.imageUrl,
      });
    }
    return result;
  }, [roomItems, owned, templates]);

  if (!open) return null;

  return (
    <div
      ref={trapRef}
      className="room-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="布置房间"
      onClick={(event) => {
        // 点四周暗色留白即可退出；点房间本身/展示位不误触
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="room-overlay-head">
        <div className="room-overlay-headtext">
          <strong>布置房间</strong>
          <small>点击空展示位摆放收藏品；点击已摆放的可替换或移动 · 按 Esc 或点「退出布置」离开</small>
        </div>
        <button type="button" className="room-overlay-close" onClick={onClose} aria-label="关闭布置房间">
          <X size={18} aria-hidden />
          <span>退出布置</span>
        </button>
      </div>
      <div className="room-overlay-stage">
        <RoomScene
          placed={placed}
          mode="home"
          onEmptySlotClick={(slot) => setPickerSlot(slot)}
          onPlacedClick={(slot) => setPickerSlot(slot)}
        />
      </div>
      {/* 小屏：右上角按钮可能被标题挤开，右下角再放一个固定退出按钮 */}
      <button
        type="button"
        className="room-overlay-close room-overlay-exit-bottom"
        onClick={onClose}
        aria-label="退出布置房间"
      >
        <X size={18} aria-hidden />
        <span>退出布置</span>
      </button>
      <SlotPickerModal open={pickerSlot !== null} slot={pickerSlot} onClose={() => setPickerSlot(null)} />
    </div>
  );
}