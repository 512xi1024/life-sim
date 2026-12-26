import { Check, Gift, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { COVER_KEYS, COVER_LABELS, getArtwork, getProjectCover } from "../../assets/artwork";
import { errorMessage } from "../../domain/errors";
import { REWARD_SETS } from "../../domain/rewardSets";
import { rewardService } from "../../services/rewardService";
import { useProjectStore } from "../../stores/useProjectStore";
import { toast } from "../../stores/useUIStore";
import type { Project } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

const THEME_COLORS = ["#A8B99D", "#D8A68B", "#6C7864", "#D9B25F", "#B98B7A", "#8FA3B0"];

interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  project?: Project | null;
  onSaved?: (project: Project) => void;
}

export function ProjectFormModal({ open, onClose, project, onSaved }: ProjectFormModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [cover, setCover] = useState("hill");
  const [themeColor, setThemeColor] = useState(THEME_COLORS[0]);
  const [rewardSetId, setRewardSetId] = useState("");
  const [setProgress, setSetProgress] = useState<Record<string, { owned: number; total: number }>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setTitle(project?.title ?? "");
    setDescription(project?.description ?? "");
    setCover(project?.cover && (COVER_KEYS as string[]).includes(project.cover) ? project.cover : "hill");
    setThemeColor(project?.themeColor ?? THEME_COLORS[0]);
    setRewardSetId(project?.rewardSetId ?? "");
    setSaving(false);
    void Promise.all(
      REWARD_SETS.map(async (set) => {
        const progress = await rewardService.getSetProgress(set.id);
        return progress ? ([set.id, { owned: progress.owned, total: progress.total }] as const) : null;
      }),
    )
      .then((entries) => {
        if (cancelled) return;
        setSetProgress(
          Object.fromEntries(entries.filter((entry): entry is NonNullable<typeof entry> => entry !== null)),
        );
      })
      .catch(() => {
        /* 进度拿不到时仍可正常选择套装 */
      });
    return () => {
      cancelled = true;
    };
  }, [open, project]);

  const handleSubmit = async () => {
    if (!title.trim()) {
      toast.error("请填写项目名称");
      return;
    }
    setSaving(true);
    try {
      if (project) {
        await useProjectStore.getState().updateProject(project.id, {
          title: title.trim(),
          description: description.trim(),
          cover,
          themeColor,
          rewardSetId,
        });
        toast.success("项目已更新");
        const updated = useProjectStore.getState().projects.find((p) => p.id === project.id);
        if (updated) onSaved?.(updated);
      } else {
        const created = await useProjectStore.getState().createProject({
          title: title.trim(),
          description: description.trim() || undefined,
          cover,
          themeColor,
          rewardSetId: rewardSetId || undefined,
        });
        toast.success("长期项目已创建，去地图上放下第一个节点吧");
        onSaved?.(created);
      }
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={project ? "编辑长期项目" : "创建长期项目"}
      subtitle={
        project
          ? "修改名称、描述、封面或主题色不会影响地图上的节点与关联记录。"
          : "长期项目不是待办清单，而是一张可以慢慢展开的地图：记录起点、探索、体验、实践与反思。"
      }
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button variant="primary" size="sm" onClick={() => void handleSubmit()} disabled={saving}>
            {saving && <LoaderCircle size={15} className="animate-spin" aria-hidden />}
            {project ? "保存修改" : "创建项目"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 pt-1">
        <div>
          <label className="field-label" htmlFor="project-title">
            项目名称 *
          </label>
          <input
            id="project-title"
            className="input"
            value={title}
            maxLength={60}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例如：学会做十道家常菜"
            autoFocus
          />
        </div>
        <div>
          <label className="field-label" htmlFor="project-desc">
            想从哪里开始、想走到哪里
          </label>
          <textarea
            id="project-desc"
            className="input !min-h-[84px]"
            value={description}
            maxLength={1000}
            rows={3}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="写给未来的自己：为什么开始？期待怎样的体验？"
          />
        </div>

        <div>
          <span className="field-label">奖励套装（可选）</span>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              className={`reward-set-option ${rewardSetId === "" ? "is-active" : ""}`}
              onClick={() => setRewardSetId("")}
              aria-pressed={rewardSetId === ""}
            >
              <Gift size={17} className="shrink-0 text-ink-soft" aria-hidden />
              <span className="min-w-0 flex-1 text-left">
                <span className="block text-[13.5px] font-semibold text-ink">不设置奖励</span>
                <span className="block text-[11.5px] text-ink-faint">点亮节点只记录进度，不发放收藏品</span>
              </span>
              {rewardSetId === "" && <Check size={16} className="shrink-0 text-forest" aria-hidden />}
            </button>
            {REWARD_SETS.map((set) => {
              const progress = setProgress[set.id];
              const active = rewardSetId === set.id;
              return (
                <button
                  key={set.id}
                  type="button"
                  className={`reward-set-option ${active ? "is-active" : ""}`}
                  onClick={() => setRewardSetId(set.id)}
                  aria-pressed={active}
                >
                  <img src={getArtwork(set.iconAssetKey)} alt="" className="h-9 w-9 shrink-0" draggable={false} />
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block text-[13.5px] font-semibold text-ink">{set.name}</span>
                    <span className="block text-[11.5px] text-ink-faint">{set.description}</span>
                  </span>
                  {progress && (
                    <span className="chip chip-outline shrink-0 !min-h-[24px] !px-2 !text-[11px]">
                      {progress.owned}/{progress.total}
                    </span>
                  )}
                  {active && <Check size={16} className="shrink-0 text-forest" aria-hidden />}
                </button>
              );
            })}
          </div>
          <p className="field-hint">
            长期项目的奖励绝不会重复：每点亮一个探索节点，必定发放套装里下一件尚未拥有的收藏品，集齐后不再掉落。
          </p>
        </div>

        <div>
          <span className="field-label">地图封面</span>
          <div className="grid grid-cols-3 gap-2">
            {COVER_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setCover(key)}
                aria-pressed={cover === key}
                className={`overflow-hidden rounded-2xl border-2 text-left transition-all ${
                  cover === key ? "border-forest shadow-[0_4px_12px_rgba(108,120,100,0.28)]" : "border-transparent opacity-80 hover:opacity-100"
                }`}
              >
                <img src={getProjectCover(key)} alt="" aria-hidden className="h-16 w-full object-cover" draggable={false} />
                <span className="block bg-cream px-2 py-1 text-center text-[12px] font-semibold text-ink">
                  {COVER_LABELS[key]}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="field-label">主题色</span>
          <div className="flex flex-wrap items-center gap-2">
            {THEME_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setThemeColor(color)}
                aria-label={`主题色 ${color}`}
                aria-pressed={themeColor === color}
                className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-transform ${
                  themeColor === color ? "scale-110 border-forest" : "border-transparent"
                }`}
              >
                <span className="h-7 w-7 rounded-full" style={{ background: color }} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
