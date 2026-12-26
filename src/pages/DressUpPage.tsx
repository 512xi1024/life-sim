import { useEffect, useMemo, useState } from "react";
import { Check, Lock, Palette, Scissors, Shirt, Smile, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  FACES,
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFITS,
  renderAvatar,
  renderPartPreview,
} from "../assets/avatarArt";
import { errorMessage } from "../domain/errors";
import { sound } from "../services/soundService";
import {
  WARDROBE_DROPS,
  WARDROBE_DROP_CHANCE,
  isPartUnlocked,
  wardrobeService,
} from "../services/wardrobeService";
import { useAvatarStore, type EquipKind } from "../stores/useAvatarStore";
import { toast } from "../stores/useUIStore";
import { cx } from "../utils/cx";

const TABS: { kind: EquipKind; label: string; icon: typeof Scissors }[] = [
  { kind: "hairStyle", label: "发型", icon: Scissors },
  { kind: "hairColor", label: "发色", icon: Palette },
  { kind: "face", label: "面部", icon: Smile },
  { kind: "outfit", label: "衣服", icon: Shirt },
];

interface Option {
  id: string;
  name: string;
  locked: boolean;
  preview: string;
}

/** 换装间（Figma「打扮伙伴」）：左侧大立绘，右侧衣橱四分类。 */
export function DressUpPage() {
  const navigate = useNavigate();
  const config = useAvatarStore((s) => s.config);
  const equip = useAvatarStore((s) => s.equip);
  const [tab, setTab] = useState<EquipKind>("hairStyle");
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void wardrobeService
        .getOwned()
        .then((ids) => {
          if (!cancelled) setOwnedIds(ids);
        })
        .catch(() => undefined);
    };
    load();
    const unsubscribe = wardrobeService.subscribe(load);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const avatarUrl = useMemo(() => renderAvatar(config, 563), [config]);

  const options = useMemo<Option[]>(() => {
    const isLocked = (kind: EquipKind, partId: string) =>
      kind !== "hairColor" && !isPartUnlocked(kind, partId, ownedIds);
    if (tab === "hairStyle") {
      return HAIR_STYLES.map((p) => ({
        id: p.id,
        name: p.name,
        locked: isLocked("hairStyle", p.id),
        preview: renderPartPreview("hairStyle", p.id, config),
      }));
    }
    if (tab === "hairColor") {
      return HAIR_COLORS.map((c) => ({
        id: c.id,
        name: c.name,
        locked: false,
        preview: renderPartPreview("hairColor", c.id, config),
      }));
    }
    if (tab === "face") {
      return FACES.map((p) => ({
        id: p.id,
        name: p.name,
        locked: isLocked("face", p.id),
        preview: renderPartPreview("face", p.id, config),
      }));
    }
    return OUTFITS.map((p) => ({
      id: p.id,
      name: p.name,
      locked: isLocked("outfit", p.id),
      preview: renderPartPreview("outfit", p.id, config),
    }));
  }, [tab, config, ownedIds]);

  const currentNames = useMemo(() => {
    const hairStyle = HAIR_STYLES.find((p) => p.id === config.hairStyle)?.name ?? config.hairStyle;
    const hairColor = HAIR_COLORS.find((c) => c.id === config.hairColor)?.name ?? config.hairColor;
    const face = FACES.find((p) => p.id === config.face)?.name ?? config.face;
    const outfit = OUTFITS.find((p) => p.id === config.outfit)?.name ?? config.outfit;
    return { hairStyle, hairColor, face, outfit };
  }, [config]);

  const handlePick = async (option: Option) => {
    if (option.locked) {
      sound.play("click");
      toast.info(`「${option.name}」还没有解锁——完成任务有机会掉落它`);
      return;
    }
    if (busyId) return;
    setBusyId(option.id);
    try {
      await equip(tab, option.id);
      sound.play("toggle");
      toast.success(`换上了「${option.name}」`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="du-shell">
      <div className="du-layout">
        <section className="du-preview" aria-label="伙伴形象预览">
          <div className="du-ribbon">打扮伙伴</div>
          <div className="du-character-shadow" aria-hidden />
          <img className="du-character" src={avatarUrl} alt="我的伙伴形象" draggable={false} />
        </section>

        <section className="du-closet" aria-label="我的衣橱">
          <div className="du-closet-head">
            <h1 className="du-closet-title">我的衣橱</h1>
            <div className="du-progress" aria-label="衣橱收集进度">
              <span className="du-progress-text">
                衣橱收集 {ownedIds.length} / {WARDROBE_DROPS.length}
              </span>
              <div className="du-progress-bar" aria-hidden>
                <span
                  style={{
                    width: `${Math.min(100, (ownedIds.length / WARDROBE_DROPS.length) * 100)}%`,
                  }}
                />
              </div>
            </div>
            <button
              type="button"
              className="du-close"
              aria-label="回到我的小屋"
              onClick={() => {
                sound.play("click");
                navigate("/");
              }}
            >
              <X size={24} strokeWidth={2.6} aria-hidden />
            </button>
          </div>

          <div className="du-tabs" role="tablist" aria-label="换装部位">
            {TABS.map(({ kind, label, icon: Icon }) => (
              <button
                key={kind}
                type="button"
                role="tab"
                aria-selected={tab === kind}
                className={cx("du-tab", tab === kind && "is-active")}
                onClick={() => {
                  setTab(kind);
                  sound.play("click");
                }}
              >
                <Icon size={22} strokeWidth={2.2} aria-hidden />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="du-grid" role="tabpanel" aria-label={`${TABS.find((t) => t.kind === tab)?.label}选项`}>
            {options.map((option) => {
              const worn = config[tab] === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={cx(
                    "du-option",
                    worn && "is-worn",
                    option.locked && "is-locked",
                  )}
                  aria-pressed={worn}
                  title={option.locked ? `${option.name} · 掉落` : option.name}
                  onClick={() => void handlePick(option)}
                >
                  {option.locked ? (
                    <span className="du-option-lock-icon" aria-hidden>
                      <Lock size={36} strokeWidth={2.2} />
                    </span>
                  ) : (
                    <img src={option.preview} alt="" draggable={false} />
                  )}
                  <span className="du-option-name">{option.name}</span>
                  {option.locked ? (
                    <span className="du-option-lock-tip">掉落</span>
                  ) : worn ? (
                    <span className="du-option-check" aria-hidden>
                      <Check size={16} strokeWidth={3} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="du-current" aria-live="polite">
            <b>当前装备</b>
            <span>
              {currentNames.hairStyle} · {currentNames.hairColor} · {currentNames.face} ·{" "}
              {currentNames.outfit}
            </span>
          </div>

          <div className="du-drop-info">
            <strong>
              ✦ 完成任务，约有 {Math.round(WARDROBE_DROP_CHANCE * 100)}% 的几率掉落稀有部件
            </strong>
            <span>{WARDROBE_DROPS.map((drop) => drop.name).join(" · ")}</span>
          </div>
        </section>
      </div>
    </div>
  );
}
