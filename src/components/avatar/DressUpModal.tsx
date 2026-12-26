import { useEffect, useMemo, useState } from "react";
import { Lock } from "lucide-react";
import {
  FACES,
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFITS,
  renderAvatar,
  renderPartPreview,
} from "../../assets/avatarArt";
import { errorMessage } from "../../domain/errors";
import { sound } from "../../services/soundService";
import { WARDROBE_DROPS, isPartUnlocked, wardrobeService } from "../../services/wardrobeService";
import { useAvatarStore, type EquipKind } from "../../stores/useAvatarStore";
import { toast } from "../../stores/useUIStore";
import { Modal } from "../common/Modal";
import { cx } from "../../utils/cx";

const TABS: { kind: EquipKind; label: string }[] = [
  { kind: "hairStyle", label: "发型" },
  { kind: "hairColor", label: "发色" },
  { kind: "face", label: "面部" },
  { kind: "outfit", label: "衣服" },
];

interface Option {
  id: string;
  name: string;
  locked: boolean;
  rarity?: string;
  preview: string;
  swatch?: string;
}

/**
 * 换装弹窗：用户的虚拟伙伴形象（发型 / 发色 / 面部 / 衣服）。
 * 基础部件始终可用；其余部件靠完成任务掉落解锁（见 wardrobeService）。
 */
export function DressUpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const config = useAvatarStore((s) => s.config);
  const equip = useAvatarStore((s) => s.equip);
  const [tab, setTab] = useState<EquipKind>("hairStyle");
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  // 打开时读取已掉落的部件
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void wardrobeService
      .getOwned()
      .then((ids) => {
        if (!cancelled) setOwnedIds(ids);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open]);

  const avatarUrl = useMemo(() => renderAvatar(config, 240), [config]);

  const options: Option[] = useMemo(() => {
    const isLocked = (kind: EquipKind, partId: string) =>
      kind !== "hairColor" && !isPartUnlocked(kind, partId, ownedIds);
    const dropOf = (partId: string) => WARDROBE_DROPS.find((d) => d.partId === partId);

    if (tab === "hairStyle") {
      return HAIR_STYLES.map((p) => ({
        id: p.id,
        name: p.name,
        locked: isLocked("hairStyle", p.id),
        rarity: dropOf(p.id)?.rarity,
        preview: renderPartPreview("hairStyle", p.id, config),
      }));
    }
    if (tab === "hairColor") {
      return HAIR_COLORS.map((c) => ({
        id: c.id,
        name: c.name,
        locked: false,
        preview: "",
        swatch: c.hex,
      }));
    }
    if (tab === "face") {
      return FACES.map((p) => ({
        id: p.id,
        name: p.name,
        locked: isLocked("face", p.id),
        rarity: dropOf(p.id)?.rarity,
        preview: renderPartPreview("face", p.id, config),
      }));
    }
    return OUTFITS.map((p) => ({
      id: p.id,
      name: p.name,
      locked: isLocked("outfit", p.id),
      rarity: dropOf(p.id)?.rarity,
      preview: renderPartPreview("outfit", p.id, config),
    }));
  }, [tab, config, ownedIds]);

  const handlePick = async (opt: Option) => {
    if (opt.locked) {
      sound.play("click");
      toast.info(`「${opt.name}」还没有解锁——完成任务有机会掉落它`);
      return;
    }
    if (busyId) return;
    setBusyId(opt.id);
    try {
      await equip(tab, opt.id);
      sound.play("toggle");
      toast.success(`换上了「${opt.name}」`);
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
      title="打扮你的伙伴"
      subtitle="完成任务会掉落新的发型、面部和衣服"
      size="lg"
    >
      <div className="dressup-body">
        <div className="dressup-preview paper-texture">
          <img src={avatarUrl} alt="我的伙伴形象" draggable={false} />
          <div className="dressup-progress">
            衣橱收集 {ownedIds.length}/{WARDROBE_DROPS.length}
          </div>
        </div>

        <div className="dressup-picker">
          <div className="dressup-tabs" role="tablist" aria-label="换装部位">
            {TABS.map((t) => (
              <button
                key={t.kind}
                type="button"
                role="tab"
                aria-selected={tab === t.kind}
                className={cx("chip chip-btn", tab === t.kind && "selected")}
                onClick={() => {
                  setTab(t.kind);
                  sound.play("click");
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="dressup-grid">
            {options.map((opt) => {
              const worn = config[tab] === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={cx("dressup-option", worn && "selected", opt.locked && "locked")}
                  aria-pressed={worn}
                  onClick={() => void handlePick(opt)}
                >
                  {tab === "hairColor" ? (
                    <span className="dressup-swatch" style={{ background: opt.swatch }} aria-hidden />
                  ) : (
                    <img src={opt.preview} alt={opt.name} draggable={false} />
                  )}
                  <span className="dressup-option-name">{opt.name}</span>
                  {opt.locked ? (
                    <span className="dressup-lock">
                      <Lock size={11} aria-hidden />
                      {opt.rarity ? `${opt.rarity} · 掉落` : "掉落"}
                    </span>
                  ) : worn ? (
                    <span className="dressup-worn">使用中</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <p className="dressup-hint">发色全部自由选用；其余部件完成任务后有机会掉落（约 35%）</p>
        </div>
      </div>
    </Modal>
  );
}