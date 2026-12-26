import { Check, Gift, LoaderCircle, Repeat } from "lucide-react";
import { useEffect, useState } from "react";
import { getArtwork } from "../../assets/artwork";
import { REWARD_SETS } from "../../domain/rewardSets";
import { errorMessage } from "../../domain/errors";
import { rewardService } from "../../services/rewardService";
import { todayKey } from "../../domain/date";
import { useProjectStore } from "../../stores/useProjectStore";
import { useTaskStore } from "../../stores/useTaskStore";
import { toast } from "../../stores/useUIStore";
import {
  TASK_CATEGORIES,
  TASK_CATEGORY_LABELS,
  type Task,
  type TaskCategory,
} from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { RepeatFields } from "./RepeatFields";
import { defaultRepeatDraft, toRepeatRule, type RepeatDraft } from "./repeatDraft";

interface TaskFormModalProps {
  open: boolean;
  onClose: () => void;
  /** 传入任务表示编辑该实例；为空表示新建 */
  task?: Task | null;
  defaultDate?: string;
  onSaved?: () => void;
}

export function TaskFormModal({ open, onClose, task, defaultDate, onSaved }: TaskFormModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<TaskCategory>("life");
  const [dueDate, setDueDate] = useState("");
  const [projectId, setProjectId] = useState("");
  const [isRepeating, setIsRepeating] = useState(false);
  const [repeat, setRepeat] = useState<RepeatDraft>(defaultRepeatDraft);
  const [rewardSetId, setRewardSetId] = useState("");
  const [setProgress, setSetProgress] = useState<Record<string, { owned: number; total: number }>>({});
  const [saving, setSaving] = useState(false);

  const projects = useProjectStore((s) => s.projects);
  const createTask = useTaskStore((s) => s.createTask);
  const updateTask = useTaskStore((s) => s.updateTask);

  useEffect(() => {
    if (!open) return;
    setTitle(task?.title ?? "");
    setDescription(task?.description ?? "");
    setCategory(task?.category ?? "life");
    setDueDate(task?.dueDate ?? defaultDate ?? todayKey());
    setProjectId(task?.projectId ?? "");
    setIsRepeating(false);
    setRepeat(defaultRepeatDraft());
    setRewardSetId(task?.rewardSetId ?? "");
    setSaving(false);
    void (async () => {
      try {
        const entries = await Promise.all(
          REWARD_SETS.map(async (s) => {
            const p = await rewardService.getSetProgress(s.id);
            return [s.id, { owned: p?.owned ?? 0, total: p?.total ?? s.templateIds.length }] as const;
          }),
        );
        setSetProgress(Object.fromEntries(entries));
      } catch {
        /* 套装进度加载失败不影响表单使用 */
      }
    })();
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
  }, [open, task, defaultDate]);

  const handleSubmit = async () => {
    if (!title.trim()) {
      toast.error("请填写任务标题");
      return;
    }
    setSaving(true);
    try {
      const base = {
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        dueDate: dueDate || undefined,
        projectId: projectId || undefined,
        rewardSetId: rewardSetId || undefined,
      };
      if (task) {
        await updateTask(task.id, base);
        toast.success("任务已更新");
      } else {
        if (isRepeating && repeat.frequency === "weekly" && repeat.weekdays.length === 0) {
          throw new Error("每周重复至少选择一天");
        }
        await createTask({
          ...base,
          repeat: isRepeating ? toRepeatRule(repeat) : undefined,
        });
        toast.success(isRepeating ? "重复任务已创建，已生成对应日期的任务实例" : "任务已创建");
      }
      onSaved?.();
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
      title={task ? "编辑任务" : "新建任务"}
      subtitle={
        task?.templateId
          ? "这是重复任务的一次实例：在这里修改只影响这一天，不会改动整个模板和历史记录。"
          : task
            ? "修改任务内容不会影响已有的完成历史。"
            : "任务可以关联长期项目，也可以设置为重复任务。"
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button variant="primary" size="sm" onClick={() => void handleSubmit()} disabled={saving}>
            {saving && <LoaderCircle size={15} className="animate-spin" aria-hidden />}
            {task ? "保存修改" : "创建任务"}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3 pt-1"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <div>
          <label className="field-label" htmlFor="task-title">
            任务标题 *
          </label>
          <input
            id="task-title"
            className="input"
            value={title}
            maxLength={80}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例如：读 20 页书"
            autoFocus
          />
        </div>

        <div>
          <label className="field-label" htmlFor="task-desc">
            描述（可选）
          </label>
          <textarea
            id="task-desc"
            className="input !min-h-[70px]"
            value={description}
            maxLength={1000}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="补充一些说明，帮助未来的自己快速开始"
            rows={2}
          />
        </div>

        <div className="form-grid">
          <div>
            <label className="field-label" htmlFor="task-category">
              分类
            </label>
            <select
              id="task-category"
              className="input"
              value={category}
              onChange={(event) => setCategory(event.target.value as TaskCategory)}
            >
              {TASK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {TASK_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="task-date">
              {isRepeating ? "开始日期（留空从今天开始）" : "计划日期（留空为随时任务）"}
            </label>
            <input
              id="task-date"
              type="date"
              className="input"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
            {dueDate && !isRepeating && (
              <button
                type="button"
                className="mt-1 text-[12px] text-ink-soft underline underline-offset-2"
                onClick={() => setDueDate("")}
              >
                清除日期
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="task-project">
            关联长期项目（可选）
          </label>
          <select
            id="task-project"
            className="input"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
          >
            <option value="">不关联项目</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.title}
              </option>
            ))}
          </select>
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
                <span className="block text-[11.5px] text-ink-faint">完成就是完成，不发放收藏品</span>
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
                  <img
                    src={getArtwork(set.iconAssetKey)}
                    alt=""
                    className="h-9 w-9 shrink-0"
                    draggable={false}
                  />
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
            日常任务完成时会从绑定套装里随机抽取一枚（可能抽到重复的）；想要必定拿到未拥有的，请把它放进长期项目的奖励里。
          </p>
        </div>

        {!task && (
          <div>
            <button
              type="button"
              className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-3 text-left transition-colors ${
                isRepeating ? "border-forest/40 bg-sage-soft/60" : "border-ink/10 bg-paper/50"
              }`}
              onClick={() => setIsRepeating((v) => !v)}
              aria-pressed={isRepeating}
            >
              <span className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                <Repeat size={17} aria-hidden />
                设置为重复任务
              </span>
              <span
                className={`relative h-6 w-11 rounded-full transition-colors ${isRepeating ? "bg-forest" : "bg-ink-faint/50"}`}
                aria-hidden
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-cream shadow transition-all ${isRepeating ? "left-[22px]" : "left-0.5"}`}
                />
              </span>
            </button>
            <p className="field-hint">
              系统会为每一天单独生成任务实例，可以分别完成、撤销或修改某一天，不影响模板与其他日期。
            </p>
            {isRepeating && (
              <div className="mt-2">
                <RepeatFields value={repeat} onChange={setRepeat} />
              </div>
            )}
          </div>
        )}

        {task?.templateId && (
          <div className="rounded-2xl bg-sage-soft/60 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-forest-deep">
            如需修改重复规则（例如改成每周三次），请到「日常任务」页底部的「重复任务模板」中编辑。
          </div>
        )}
      </form>
    </Modal>
  );
}
