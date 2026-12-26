import { ArrowRight, Check, LoaderCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { errorMessage } from "../../domain/errors";
import { getSlot } from "../../domain/scene";
import { sound } from "../../services/soundService";
import { useCollectionStore } from "../../stores/useCollectionStore";
import { useRoomStore } from "../../stores/useRoomStore";
import { toast } from "../../stores/useUIStore";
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
}

/**
 * 展示位收藏选择器：只列出已获得且允许摆在该类型展示位的收藏品。
 * 摆放到已占用的展示位 = 替换；被替换下来的收藏品仍保留在图鉴。
 */
export function SlotPickerModal({ open, onClose, slot }: SlotPickerModalProps) {
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState<string | null>(null);
  const templates = useCollectionStore((s) => s.templates);
  const owned = useCollectionStore((s) => s.owned);
  const roomItems = useRoomStore((s) => s.items);

  const eligible = useMemo(() => {
    if (!slot) return [];
    const templateMap = new Map(templates.map((t) => [t.id, t]));
    return owned
      .map((uc) => ({ uc, template: templateMap.get(uc.templateId) }))
      .filter(
        (item): item is { uc: (typeof owned)[number]; template: NonNullable<typeof item.template> } =>
          Boolean(item.template && item.template.displaySlots.includes(slot.type)),
      );
  }, [slot, templates, owned]);

  const current = slot ? roomItems.find((item) => item.slotId === slot.id) : undefined;
  const currentTemplate = current
    ? templates.find((t) => t.id === owned.find((o) => o.id === current.collectibleId)?.templateId)
    : undefined;

  const handlePlace = async (collectibleId: string, name: string) => {
    if (!slot) return;
    setBusyId(collectibleId);
    try {
      await useRoomStore.getState().placeItem(slot.id, collectibleId);
      sound.play("place");
      toast.success(`「${name}」已摆放到${slot.label}`);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyId(null);
    }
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
            const here = current?.collectibleId === uc.id;
            const elsewhere = roomItems.find((item) => item.collectibleId === uc.id && item.slotId !== slot.id);
            const elsewhereSlot = elsewhere ? getSlot(elsewhere.slotId) : undefined;
            const busy = busyId === uc.id;
            return (
              <button
                key={uc.id}
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => void handlePlace(uc.id, template.name)}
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
                  <span className="chip chip-outline shrink-0">
                    {busy ? <LoaderCircle size={14} className="animate-spin" aria-hidden /> : "摆放"}
                  </span>
                )}
              </button>
            );
          })}
          <p className="px-1 pt-1 text-[12px] text-ink-faint">
            同一件收藏品同时只会出现在一个展示位；展示位的替换与移动都会立即保存，刷新页面后仍保持原样。
          </p>
        </div>
      )}
    </Modal>
  );
}
