import { useEffect, useMemo, useState } from "react";
import { Check, Lock, Save, Scissors, Shirt, Smile, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  FACES,
  HAIR_STYLES,
  OUTFITS,
  renderAvatar,
  renderPartPreview,
  type AvatarConfig,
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
  { kind: "face", label: "面部", icon: Smile },
  { kind: "outfit", label: "衣服", icon: Shirt },
];

interface Option {
  id: string;
  name: string;
  locked: boolean;
  preview: string;
}

/** 判断两个造型在换装三个部位上是否一致 */
function sameLook(a: AvatarConfig, b: AvatarConfig) {
  return a.hairStyle === b.hairStyle && a.face === b.face && a.outfit === b.outfit;
}

/** 换装间（Figma「打扮伙伴」）：左侧大立绘，右侧衣橱三分类；点选只改预览，点「保存」才写入。 */
export function DressUpPage() {
  const navigate = useNavigate();
  const config = useAvatarStore((s) => s.config);
  const save = useAvatarStore((s) => s.save);
  const [tab, setTab] = useState<EquipKind>("hairStyle");
  const [ownedIds, setOwnedIds] = useState<string[]>([]);
  const [draft, setDraft] = useState<AvatarConfig>(config);
  const [saving, setSaving] = useState(false);

  // 存档里的当前造型变化（初始化完成 / 保存成功）时，预览同步到最新
  useEffect(() => {
    setDraft(config);
  }, [config]);

  const dirty = useMemo(() => !sameLook(draft, config), [draft, config]);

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

  const avatarUrl = useMemo(() => renderAvatar(draft, 563), [draft]);

  // 旧 Q 版掉落 id 可能还留在存档里，只统计当前掉落池内的部件
  const ownedDropCount = useMemo(
    () => ownedIds.filter((id) => WARDROBE_DROPS.some((drop) => drop.id === id)).length,
    [ownedIds],
  );

  const options = useMemo<Option[]>(() => {
    const isLocked = (kind: EquipKind, partId: string) =>
      !isPartUnlocked(kind, partId, ownedIds);
    if (tab === "hairStyle") {
      return HAIR_STYLES.map((p) => ({
        id: p.id,
        name: p.name,
        locked: isLocked("hairStyle", p.id),
        preview: renderPartPreview("hairStyle", p.id, draft),
      }));
    }
    if (tab === "face") {
      return FACES.map((p) => ({
        id: p.id,
        name: p.name,
        locked: isLocked("face", p.id),
        preview: renderPartPreview("face", p.id, draft),
      }));
    }
    return OUTFITS.map((p) => ({
      id: p.id,
      name: p.name,
      locked: isLocked("outfit", p.id),
      preview: renderPartPreview("outfit", p.id, draft),
    }));
  }, [tab, draft, ownedIds]);

  const currentNames = useMemo(() => {
    const hairStyle = HAIR_STYLES.find((p) => p.id === draft.hairStyle)?.name ?? draft.hairStyle;
    const face = FACES.find((p) => p.id === draft.face)?.name ?? draft.face;
    const outfit = OUTFITS.find((p) => p.id === draft.outfit)?.name ?? draft.outfit;
    return { hairStyle, face, outfit };
  }, [draft]);

  const handlePick = (option: Option) => {
    if (option.locked) {
      sound.play("click");
      toast.info(`「${option.name}」还没有解锁——完成任务有机会掉落它`);
      return;
    }
    if (draft[tab] === option.id) {
      sound.play("click");
      return;
    }
    setDraft((prev) => ({ ...prev, [tab]: option.id }));
    sound.play("toggle");
  };

  const handleSave = async () => {
    if (saving) return;
    if (!dirty) {
      toast.info("造型没有新的改动");
      return;
    }
    setSaving(true);
    try {
      await save({ ...draft });
      sound.play("complete");
      toast.success("新的造型已保存");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const handleExit = () => {
    if (saving) return;
    if (dirty) toast.info("已放弃未保存的造型改动");
    sound.play("click");
    navigate("/");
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
                衣橱收集 {ownedDropCount} / {WARDROBE_DROPS.length}
              </span>
              <div className="du-progress-bar" aria-hidden>
                <span
                  style={{
                    width: `${Math.min(100, (ownedDropCount / WARDROBE_DROPS.length) * 100)}%`,
                  }}
                />
              </div>
            </div>
            <div className="du-head-actions">
              <button
                type="button"
                className="du-save"
                onClick={() => void handleSave()}
                disabled={saving || !dirty}
                aria-label="保存造型"
              >
                <Save size={20} strokeWidth={2.4} aria-hidden />
                <span>{saving ? "保存中…" : "保存"}</span>
              </button>
              <button
                type="button"
                className="du-close"
                aria-label="回到我的小屋"
                onClick={handleExit}
              >
                <X size={24} strokeWidth={2.6} aria-hidden />
              </button>
            </div>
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
              const worn = draft[tab] === option.id;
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
                  onClick={() => handlePick(option)}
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
            <b>{dirty ? "预览造型" : "当前装备"}</b>
            <span>
              {currentNames.hairStyle} · {currentNames.face} ·{" "}
              {currentNames.outfit}
            </span>
          </div>

          <div className="du-drop-info">
            <strong>
              ✦ 完成番茄钟专注，约有 {Math.round(WARDROBE_DROP_CHANCE * 100)}% 的基础几率掉落换装部件；单次专注越久，越容易掉落未拥有与限定部件
            </strong>
            <span>{WARDROBE_DROPS.map((drop) => drop.name).join(" · ")}</span>
          </div>
        </section>
      </div>
    </div>
  );
}
