import { Save, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { cx } from "../../utils/cx";
import { errorMessage } from "../../domain/errors";
import { REWARD_SETS, REWARD_SET_LABELS } from "../../domain/rewardSets";
import { getSlot, ROOM_SCENE } from "../../domain/scene";
import { isTopTrap, useFocusTrap } from "../../hooks/useFocusTrap";
import { sound } from "../../services/soundService";
import type { RoomLayoutEntry } from "../../services/roomService";
import { useCollectionStore } from "../../stores/useCollectionStore";
import { useRoomStore } from "../../stores/useRoomStore";
import { toast } from "../../stores/useUIStore";
import { ROOM_SLOT_TYPE_LABELS, type RoomSlot } from "../../types";
import { SlotPickerModal } from "../collection/SlotPickerModal";
import { RoomScene, buildPlacedEntries } from "./RoomScene";

interface SidebarItem {
  collectibleId: string;
  templateId: string;
  name: string;
  imageUrl: string;
  displaySlots: string[];
}

interface DragState {
  item: SidebarItem;
  startX: number;
  startY: number;
  started: boolean;
}

const serialize = (entries: Array<{ slotId: string; collectibleId: string }>) =>
  entries
    .map((entry) => `${entry.slotId}:${entry.collectibleId}`)
    .sort()
    .join("|");

const slotTypeText = (slots: string[]) =>
  slots.map((type) => (ROOM_SLOT_TYPE_LABELS as Record<string, string>)[type] ?? type).join("、");

/**
 * 「布置房间」浮层：全屏展示 2D 分层房间。
 * - 左侧按套装分类的收藏品侧边栏，可拖拽到展示位或先选中再点展示位；
 * - 点空展示位打开收藏选择器，点已摆放的展示位可替换 / 移动 / 收回；
 * - 所有改动只写入本地草稿，点「保存」才一次性落库；不保存退出不会改变房间。
 */
export function RoomOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const roomItems = useRoomStore((s) => s.items);
  const owned = useCollectionStore((s) => s.owned);
  const templates = useCollectionStore((s) => s.templates);
  const [draft, setDraft] = useState<RoomLayoutEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pickerSlot, setPickerSlot] = useState<RoomSlot | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("all");
  const [ghost, setGhost] = useState<{ item: SidebarItem; x: number; y: number } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ slotId: string; ok: boolean } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const trapRef = useFocusTrap<HTMLDivElement>(open);
  const navigate = useNavigate();

  // 打开时先加载最新数据，再把已保存布置深拷贝成草稿
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setReady(false);
    setDraft([]);
    setSelectedId(null);
    setActiveCategory("all");
    setPickerSlot(null);
    void Promise.all([
      useRoomStore.getState().load(),
      useCollectionStore.getState().load(),
    ]).then(() => {
      if (cancelled) return;
      setDraft(
        useRoomStore
          .getState()
          .items.map((item) => ({ slotId: item.slotId, collectibleId: item.collectibleId })),
      );
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const dirty = useMemo(() => ready && serialize(draft) !== serialize(roomItems), [ready, draft, roomItems]);

  const handleExit = () => {
    if (saving) return;
    if (dirty) toast.info("已放弃未保存的布置改动");
    sound.play("click");
    onClose();
  };

  // Esc 退出布置房间；收藏品选择弹窗在最上层时，Esc 交给弹窗自己关闭
  const handleExitRef = useRef(handleExit);
  handleExitRef.current = handleExit;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (pickerSlot !== null || !isTopTrap(trapRef.current)) return;
      handleExitRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pickerSlot, trapRef]);

  const allItems = useMemo<SidebarItem[]>(() => {
    const templateMap = new Map(templates.map((t) => [t.id, t]));
    const result: SidebarItem[] = [];
    for (const uc of owned) {
      const template = templateMap.get(uc.templateId);
      if (!template) continue;
      result.push({
        collectibleId: uc.id,
        templateId: template.id,
        name: template.name,
        imageUrl: template.imageUrl,
        displaySlots: template.displaySlots,
      });
    }
    return result;
  }, [owned, templates]);

  const categories = useMemo(() => {
    const used = new Set<string>();
    const groups = REWARD_SETS.map((set) => {
      const items = allItems.filter((item) => set.templateIds.includes(item.templateId));
      for (const item of items) used.add(item.templateId);
      return {
        key: set.id,
        label: REWARD_SET_LABELS[set.id] ?? set.name,
        items,
      };
    }).filter((group) => group.items.length > 0);
    const others = allItems.filter((item) => !used.has(item.templateId));
    return [
      { key: "all", label: "全部", items: allItems },
      ...groups,
      ...(others.length > 0 ? [{ key: "other", label: "其他收藏", items: others }] : []),
    ];
  }, [allItems]);

  const visibleItems = useMemo(() => {
    const group = categories.find((cat) => cat.key === activeCategory);
    return group ? group.items : allItems;
  }, [categories, activeCategory, allItems]);

  const placed = useMemo(() => buildPlacedEntries(draft, owned, templates), [draft, owned, templates]);

  const selectedItem = useMemo(
    () => (selectedId ? allItems.find((item) => item.collectibleId === selectedId) : undefined),
    [selectedId, allItems],
  );

  const compatibleSlotIds = useMemo(() => {
    const source = ghost?.item ?? selectedItem;
    if (!source) return [];
    return ROOM_SCENE.slots
      .filter((slot) => source.displaySlots.includes(slot.type))
      .map((slot) => slot.id);
  }, [ghost, selectedItem]);

  const placeInDraft = (slotId: string, collectibleId: string) => {
    setDraft((prev) => [
      ...prev.filter((entry) => entry.slotId !== slotId && entry.collectibleId !== collectibleId),
      { slotId, collectibleId },
    ]);
  };

  // 拖拽：pointer 事件统一处理鼠标与触屏；移动超过 6px 才算拖拽，否则按点击选中处理
  useEffect(() => {
    if (!open) return;
    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (!drag.started) {
        const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
        if (distance < 6) return;
        drag.started = true;
      }
      setGhost({ item: drag.item, x: event.clientX, y: event.clientY });
      const element = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-slot-id]");
      const slot = element?.dataset.slotId ? getSlot(element.dataset.slotId) : undefined;
      setDropTarget(
        slot ? { slotId: slot.id, ok: drag.item.displaySlots.includes(slot.type) } : null,
      );
    };

    const finish = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      if (!drag.started) return;
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
      const element = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-slot-id]");
      const slot = element?.dataset.slotId ? getSlot(element.dataset.slotId) : undefined;
      if (slot) {
        if (drag.item.displaySlots.includes(slot.type)) {
          placeInDraft(slot.id, drag.item.collectibleId);
          sound.play("place");
          toast.success(`「${drag.item.name}」已放到${slot.label}`);
          setSelectedId(null);
        } else {
          sound.play("click");
          toast.info(
            `「${drag.item.name}」不能摆在${slot.label}，适合：${slotTypeText(drag.item.displaySlots)}`,
          );
        }
      }
      setGhost(null);
      setDropTarget(null);
    };

    const cancel = () => {
      dragRef.current = null;
      setGhost(null);
      setDropTarget(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", cancel);
    };
    // placeInDraft 只用函数式 setState，不需要作为依赖
  }, [open]);

  const handleSlotClick = (slot: RoomSlot) => {
    if (selectedItem) {
      if (!selectedItem.displaySlots.includes(slot.type)) {
        sound.play("click");
        toast.info(
          `「${selectedItem.name}」不能摆在${slot.label}，适合：${slotTypeText(selectedItem.displaySlots)}`,
        );
        return;
      }
      placeInDraft(slot.id, selectedItem.collectibleId);
      sound.play("place");
      toast.success(`「${selectedItem.name}」已放到${slot.label}`);
      setSelectedId(null);
      return;
    }
    setPickerSlot(slot);
  };

  const handleItemClick = (item: SidebarItem) => {
    if (suppressClickRef.current) return;
    sound.play("toggle");
    setSelectedId((prev) => (prev === item.collectibleId ? null : item.collectibleId));
  };

  const handleSave = async () => {
    if (!ready || saving) return;
    if (!dirty) {
      toast.info("房间布置没有新的改动");
      return;
    }
    setSaving(true);
    try {
      await useRoomStore.getState().saveLayout(draft);
      sound.play("complete");
      toast.success("房间布置已保存");
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handlePick = (collectibleId: string, name: string) => {
    if (!pickerSlot) return;
    placeInDraft(pickerSlot.id, collectibleId);
    sound.play("place");
    toast.success(`「${name}」已放到${pickerSlot.label}`);
  };

  const handleClear = () => {
    if (!pickerSlot) return;
    setDraft((prev) => prev.filter((entry) => entry.slotId !== pickerSlot.id));
    sound.play("click");
    toast.success(`已收回${pickerSlot.label}上的收藏品`);
  };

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
        if (event.target === event.currentTarget) handleExit();
      }}
    >
      <div className="room-overlay-head">
        <div className="room-overlay-headtext">
          <strong>布置房间</strong>
          <small>
            从左侧挑一件收藏品，拖到房间里或点选后再点展示位 · 改完点「保存」才会生效，不保存退出不会改变房间
          </small>
        </div>
        <div className="room-overlay-actions">
          <button
            type="button"
            className="room-overlay-save"
            onClick={() => void handleSave()}
            disabled={!ready || saving || !dirty}
            aria-label="保存房间布置"
          >
            <Save size={18} aria-hidden />
            <span>{saving ? "保存中…" : "保存"}</span>
          </button>
          <button type="button" className="room-overlay-close" onClick={handleExit} aria-label="关闭布置房间">
            <X size={18} aria-hidden />
            <span>退出</span>
          </button>
        </div>
      </div>

      <div className="room-overlay-body">
        <aside className="room-closet" aria-label="我的收藏品">
          <div className="room-closet-head">
            <h2 className="room-closet-title">我的收藏品</h2>
            <p className="room-closet-sub">拖到房间里，或点选后再点展示位</p>
          </div>
          <div className="room-closet-cats" role="tablist" aria-label="收藏品分组">
            {categories.map((cat) => (
              <button
                key={cat.key}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat.key}
                className={cx("room-closet-cat", activeCategory === cat.key && "is-active")}
                onClick={() => {
                  setActiveCategory(cat.key);
                  sound.play("click");
                }}
              >
                <span>{cat.label}</span>
                <em>{cat.items.length}</em>
              </button>
            ))}
          </div>
          <div className="room-closet-items" role="tabpanel" aria-label="可摆放的收藏品">
            {visibleItems.map((item) => {
              const selected = selectedItem?.collectibleId === item.collectibleId;
              return (
                <button
                  key={item.collectibleId}
                  type="button"
                  className={cx("room-closet-item", selected && "is-selected")}
                  aria-pressed={selected}
                  title={`${item.name} · 适合：${slotTypeText(item.displaySlots)}`}
                  onPointerDown={(event) => {
                    if (event.button !== 0) return;
                    dragRef.current = {
                      item,
                      startX: event.clientX,
                      startY: event.clientY,
                      started: false,
                    };
                  }}
                  onClick={() => handleItemClick(item)}
                >
                  <img src={item.imageUrl} alt="" aria-hidden draggable={false} />
                  <span className="room-closet-item-name">{item.name}</span>
                </button>
              );
            })}
            {visibleItems.length === 0 && (
              <p className="room-closet-empty">这一组还没有可以摆放的收藏品</p>
            )}
          </div>
          <p className="room-closet-tip">
            {selectedItem
              ? `已选中「${selectedItem.name}」：点击高亮的展示位摆放，或拖到房间里`
              : "同一件收藏品只会出现在一个展示位；点已摆放的可替换或收回"}
          </p>
        </aside>

        <div className="room-overlay-stage">
          {ready ? (
            <RoomScene
              placed={placed}
              mode="home"
              fit="contain"
              compatibleSlotIds={compatibleSlotIds}
              dropTarget={dropTarget}
              onEmptySlotClick={handleSlotClick}
              onPlacedClick={(slot) => handleSlotClick(slot)}
              onFurnitureClick={(layer) => {
                if (!layer.route) return;
                sound.play("open");
                onClose();
                navigate(layer.route);
              }}
            />
          ) : (
            <div className="room-overlay-loading" role="status">
              正在打开房间…
            </div>
          )}
        </div>
      </div>

      {/* 小屏：右上角按钮可能被标题挤开，右下角再放一个固定退出按钮 */}
      <button
        type="button"
        className="room-overlay-close room-overlay-exit-bottom"
        onClick={handleExit}
        aria-label="退出布置房间"
      >
        <X size={18} aria-hidden />
        <span>退出</span>
      </button>

      {ghost && (
        <div
          className="room-drag-ghost"
          style={{ left: ghost.x, top: ghost.y }}
          aria-hidden
        >
          <img src={ghost.item.imageUrl} alt="" draggable={false} />
          <span>{ghost.item.name}</span>
        </div>
      )}

      <SlotPickerModal
        open={pickerSlot !== null}
        slot={pickerSlot}
        layout={draft}
        onPick={handlePick}
        onClear={handleClear}
        onClose={() => setPickerSlot(null)}
      />
    </div>
  );
}
