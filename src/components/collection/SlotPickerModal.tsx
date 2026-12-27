import { ArrowRight, Check, Undo2 } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { getSlot } from "../../domain/scene";
import type { RoomLayoutEntry } from "../../services/roomService";
import { useCollectionStore } from "../../stores/useCollectionStore";
import {
  COLLECTIBLE_CATEGORY_LABELS,
  ROOM_SLOT_TYPE_LABELS,
  type RoomSlot,
} from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { EmptyState } from "../common/States";

interface SlotPickerModalProps {
  open: boolean;
  onClose: () => void;
  slot: RoomSlot | null;
  /** 当前布置草稿（不是数据库里的已保存版本） */
  layout: RoomLayoutEntry[];
  /** 把某件收藏品放进这个展示位（只改草稿，点「保存」才落库） */
  onPick: (collectibleId: string, name: string) => void;
  /** 收回这个展示位上的收藏品（只改草稿） */
  onClear?: () => void;
}

/**
 * 展示位收藏选择器：只列出已获得且允许摆在该类型展示位的收藏品。
 * 摆放到已占用的展示位 = 替换；被替换下来的收藏品仍保留在图鉴。
 * 所有改动只作用于布置草稿，由 RoomOverlay 的「保存」统一落库。
 */
export function SlotPickerModal({
  open,
  onClose,
  slot,
  layout,
  onPick,
  onClear,
}: SlotPickerModalProps) {
  const navigate = useNavigate();
  const templates = useCollectionStore((s) => s.templates);
  const owned = useCollectionStore((s) => s.owned);

  const templateByOwnedId = useMemo(() => {
    const templateMap = new Map(templates.map((t) => [t.id, t]));
    const map = new Map<string, (typeof templates)[number]>();
    for (const uc of owned) {
      const template = templateMap.get(uc.templateId);
      if (template) map.set(uc.id, template);
    }
    return map;
  }, [templates, owned]);

  const eligible = useMemo(() => {
    if (!slot) return [];
    return owned
      .map((uc) => ({ uc, template: templateByOwnedId.get(uc.id) }))
      .filter(
        (item): item is { uc: (typeof owned)[number]; template: (typeof templates)[number] } =>
          Boolean(item.template && item.template.displaySlots.includes(slot.type)),
      );
  }, [slot, owned, templateByOwnedId]);

  const currentId = slot ? layout.find((item) => item.slotId === slot.id)?.collectibleId : undefined;
  const currentTemplate = currentId ? templateByOwnedId.get(currentId) : undefined;

  const handlePick = (collectibleId: string, name: string) => {
    if (!slot) return;
    onPick(collectibleId, name);
    onClose();
  };

  const handleClear = () => {
    onClear?.();
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={slot ? `布置${slot.label}` : "选择收藏品"}
      subtitle={
        slot
          ? currentTemplate
            ? `这里现在摆放着「${currentTemplate.name}」。选择其他收藏品会替换它，被替换的收藏品仍归你所有。`
            : `从已获得的收藏品中挑选适合${ROOM_SLOT_TYPE_LABELS[slot.type]}的物件。`
          : undefined
      }
      size="md"
    >
      {!slot ? null : eligible.length === 0 ? (
        <EmptyState
          icon={<Check size={24} aria-hidden />}
          title="还没有适合摆在这里的收藏品"
          description={`完成日常任务、记录生活瞬间或探索长期项目，都可能解锁可以摆在${ROOM_SLOT_TYPE_LABELS[slot.type]}上的收藏品。`}
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                onClose();
                navigate("/collection");
              }}
            >
              去收藏图鉴看看
              <ArrowRight size={15} aria-hidden />
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-2 pb-1">
          {eligible.map(({ uc, template }) => {
            const here = currentId === uc.id;
            const elsewhere = layout.find((item) => item.collectibleId === uc.id && item.slotId !== slot.id);
            const elsewhereSlot = elsewhere ? getSlot(elsewhere.slotId) : undefined;
            return (
              <button
                key={uc.id}
                type="button"
                onClick={() => handlePick(uc.id, template.name)}
                className={`flex items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors ${
                  here
                    ? "border-forest/50 bg-sage-soft/60"
                    : "border-ink/10 bg-paper/40 hover:border-sage hover:bg-cream"
                }`}
              >
                <img
                  src={template.imageUrl}
                  alt=""
                  aria-hidden
                  className="h-14 w-14 shrink-0 rounded-2xl object-contain"
                  draggable={false}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] font-semibold text-ink">{template.name}</div>
                  <div className="mt-0.5 text-[12px] text-ink-soft">
                    {COLLECTIBLE_CATEGORY_LABELS[template.category]}
                    {template.rarity ? ` · ${template.rarity}` : ""}
                  </div>
                  {elsewhereSlot && !here && (
                    <div className="mt-1 text-[11.5px] text-terracotta-deep">
                      目前在{elsewhereSlot.label}，选择后会移动到这里
                    </div>
                  )}
                </div>
                {here ? (
                  <span className="chip chip-forest shrink-0">正在这里</span>
                ) : (
                  <span className="chip chip-outline shrink-0">摆放</span>
                )}
              </button>
            );
          })}
          {currentTemplate && onClear && (
            <Button variant="soft" size="sm" className="self-start" onClick={handleClear}>
              <Undo2 size={15} aria-hidden />
              收回「{currentTemplate.name}」
            </Button>
          )}
          <p className="px-1 pt-1 text-[12px] text-ink-faint">
            这里的更换和移动只会记在布置草稿里，点右上角「保存」后才会真正生效；不保存直接退出不会改动房间。
          </p>
        </div>
      )}
    </Modal>
  );
}
