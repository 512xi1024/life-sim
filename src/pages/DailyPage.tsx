import { Check, History, Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getCollectibleArt } from "../assets/artwork";
import { GamePage } from "../components/layout/GamePage";
import { TaskFormModal } from "../components/tasks/TaskFormModal";
import { TaskHistoryDrawer } from "../components/tasks/TaskHistoryDrawer";
import { TaskTemplateModal } from "../components/tasks/TaskTemplateModal";
import { describeRepeat, formatDateLabel, parseDateKey, toDateKey, todayKey } from "../domain/date";
import { errorMessage } from "../domain/errors";
import { getRewardSet } from "../domain/rewardSets";
import { useProjectStore } from "../stores/useProjectStore";
import { useTaskStore } from "../stores/useTaskStore";
import { confirmAction, toast } from "../stores/useUIStore";
import { sound } from "../services/soundService";
import {
  TASK_CATEGORIES,
  TASK_CATEGORY_LABELS,
  type Task,
  type TaskCategory,
  type TaskTemplate,
} from "../types";
import { cx } from "../utils/cx";

type StatusFilter = "all" | "pending" | "completed";

const SET_LABELS: Record<string, string> = {
  set_birds: "鸟类组",
  set_flowers: "花卉组",
  set_stars: "星光组",
  set_cards: "时光收藏卡",
};

const CATEGORY_STICKER: Record<TaskCategory, string> = {
  study: "📖",
  work: "💼",
  health: "🫖",
  life: "🌱",
  creative: "🎨",
  other: "✨",
};

function dayLabel(key: string): string {
  try {
    const d = parseDateKey(key);
    const weekday = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
    return `${formatDateLabel(key)} 周${weekday}${key === todayKey() ? " · 今天" : ""}`;
  } catch {
    return key;
  }
}

function shiftDate(key: string, delta: number): string {
  try {
    const d = parseDateKey(key);
    d.setDate(d.getDate() + delta);
    return toDateKey(d);
  } catch {
    return key;
  }
}

interface TaskRowProps {
  task: Task;
  projectName?: string;
  busy: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onHistory: () => void;
}

function TaskRow({ task, projectName, busy, onToggle, onEdit, onDelete, onHistory }: TaskRowProps) {
  const completed = task.status === "completed";
  const set = getRewardSet(task.rewardSetId);
  const badge = completed
    ? "已完成"
    : set
      ? (SET_LABELS[set.id] ?? set.name)
      : !task.dueDate
        ? "随时任务"
        : TASK_CATEGORY_LABELS[task.category];
  const subtitle =
    task.description ||
    (projectName ? `项目 · ${projectName}` : task.templateId ? "重复任务" : !task.dueDate ? "随时任务" : undefined);
  return (
    <div className={cx("dl-row", completed && "is-done")}>
      <button
        type="button"
        className={cx("dl-check", completed && "is-done")}
        onClick={onToggle}
        disabled={busy}
        aria-pressed={completed}
        aria-label={completed ? `撤销完成：${task.title}` : `完成任务：${task.title}`}
      >
        <Check size={21} strokeWidth={3.4} aria-hidden />
      </button>
      <span className="dl-sticker" aria-hidden>
        {CATEGORY_STICKER[task.category]}
      </span>
      <span className="dl-row-main">
        <span className="dl-row-title">{task.title}</span>
        {subtitle && <span className="dl-row-sub">{subtitle}</span>}
      </span>
      <span className="dl-row-badge">{badge}</span>
      <span className="dl-row-actions">
        <button
          type="button"
          className="dl-icon-btn"
          onClick={onHistory}
          aria-label={`查看「${task.title}」的完成历史`}
          title="完成历史"
        >
          <History size={16} />
        </button>
        <button
          type="button"
          className="dl-icon-btn"
          onClick={onEdit}
          aria-label={`编辑「${task.title}」`}
          title="编辑"
        >
          <Pencil size={16} />
        </button>
        <button
          type="button"
          className="dl-icon-btn is-danger"
          onClick={onDelete}
          aria-label={`删除「${task.title}」`}
          title="删除"
        >
          <Trash2 size={16} />
        </button>
      </span>
    </div>
  );
}

/** 日常任务（Figma「日常任务」）：手账本清单 + 打卡花园/奖励预览。 */
export function DailyPage() {
  const [date, setDate] = useState(todayKey());
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [historyTask, setHistoryTask] = useState<Task | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<TaskTemplate | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const toggleLockRef = useRef(0);

  const tasks = useTaskStore((s) => s.tasks);
  const templates = useTaskStore((s) => s.templates);
  const loading = useTaskStore((s) => s.loading);
  const loaded = useTaskStore((s) => s.loaded);
  const error = useTaskStore((s) => s.error);
  const projects = useProjectStore((s) => s.projects);

  useEffect(() => {
    void useTaskStore.getState().loadAll();
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
  }, []);

  useEffect(() => {
    void useTaskStore
      .getState()
      .loadForDate(date)
      .catch((err: unknown) => toast.error(errorMessage(err)));
  }, [date]);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p.title])), [projects]);

  const dayTasksAll = useMemo(
    () => tasks.filter((t) => t.dueDate === date && (categoryFilter === "all" || t.category === categoryFilter)),
    [tasks, date, categoryFilter],
  );
  const undatedTasks = useMemo(
    () => tasks.filter((t) => !t.dueDate && (categoryFilter === "all" || t.category === categoryFilter)),
    [tasks, categoryFilter],
  );

  const pending = useMemo(
    () =>
      [...dayTasksAll.filter((t) => t.status === "pending"), ...undatedTasks.filter((t) => t.status === "pending")].sort(
        (a, b) => a.createdAt.localeCompare(b.createdAt),
      ),
    [dayTasksAll, undatedTasks],
  );
  const completed = useMemo(
    () =>
      [...dayTasksAll.filter((t) => t.status === "completed"), ...undatedTasks.filter((t) => t.status === "completed")].sort(
        (a, b) => b.updatedAt.localeCompare(a.updatedAt),
      ),
    [dayTasksAll, undatedTasks],
  );

  const totalDay = dayTasksAll.length;
  const completedCount = dayTasksAll.filter((t) => t.status === "completed").length;
  const dayPendingCount = totalDay - completedCount;
  const undatedPendingCount = undatedTasks.filter((t) => t.status === "pending").length;
  const percent = totalDay > 0 ? Math.round((completedCount / totalDay) * 100) : 0;
  const stampCount = totalDay > 0 ? Math.round((completedCount / totalDay) * 5) : 0;

  const showPending = statusFilter !== "completed";
  const showCompleted = statusFilter !== "pending";
  const hasAny = (showPending && pending.length > 0) || (showCompleted && completed.length > 0);

  const openCreate = () => {
    setEditingTask(null);
    setFormOpen(true);
  };
  const openEdit = (task: Task) => {
    setEditingTask(task);
    setFormOpen(true);
  };

  const handleToggle = async (task: Task) => {
    // 防连点：状态切换进行中或距上次点击不足 450ms 时忽略，避免「完成→立刻撤销」
    const now = Date.now();
    if (busyTaskId || now - toggleLockRef.current < 450) return;
    toggleLockRef.current = now;
    setBusyTaskId(task.id);
    try {
      if (task.status === "completed") {
        await useTaskStore.getState().reopenTask(task.id);
        toast.info("已撤销完成，历史记录中有据可查");
      } else {
        await useTaskStore.getState().completeTask(task.id);
        sound.play("unlock");
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleDelete = async (task: Task) => {
    const repeating = Boolean(task.templateId);
    const ok = await confirmAction({
      title: "删除这个任务？",
      message: repeating
        ? `「${task.title}」是重复任务的一次实例。\n删除只会移除这一天的实例，重复模板和其他日期不受影响；这一天的完成记录也会一并清除，且之后不会自动重新生成。`
        : `「${task.title}」及其完成历史将被永久删除，此操作无法撤销。`,
      confirmLabel: "删除",
      danger: true,
    });
    if (!ok) return;
    try {
      await useTaskStore.getState().deleteTask(task.id);
      toast.success(repeating ? "已移除这一天的实例" : "任务已删除");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const handleDeleteTemplate = async (template: TaskTemplate) => {
    const ok = await confirmAction({
      title: "删除这个重复任务？",
      message: `模板「${template.title}」将被删除，未来尚未完成的实例会一并移除；\n已经完成的实例会作为历史任务保留下来。`,
      confirmLabel: "删除模板",
      danger: true,
    });
    if (!ok) return;
    try {
      await useTaskStore.getState().deleteTemplate(template.id);
      toast.success("重复任务模板已删除");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const renderRow = (task: Task) => (
    <TaskRow
      key={task.id}
      task={task}
      projectName={task.projectId ? projectMap.get(task.projectId) : undefined}
      busy={busyTaskId === task.id}
      onToggle={() => void handleToggle(task)}
      onEdit={() => openEdit(task)}
      onDelete={() => void handleDelete(task)}
      onHistory={() => setHistoryTask(task)}
    />
  );

  return (
    <>
      <GamePage
        tone="#c6e5d8"
        icon="/ui/home/daily.webp"
        title="日常任务"
        subtitle={`${dayLabel(date)} · 今日已完成 ${completedCount}/${totalDay}`}
        actions={
          <>
            <button
              type="button"
              className="qp-close"
              style={{ width: 44, height: 44, fontSize: 30, background: "#f3e8ce" }}
              onClick={() => setDate((d) => shiftDate(d, -1))}
              aria-label="前一天"
              title="前一天"
            >
              ‹
            </button>
            <button
              type="button"
              className="qp-close"
              style={{ width: 44, height: 44, fontSize: 30, background: "#f3e8ce" }}
              onClick={() => setDate((d) => shiftDate(d, 1))}
              aria-label="后一天"
              title="后一天"
            >
              ›
            </button>
            <button
              type="button"
              className="qp-btn yellow"
              onClick={() => {
                openCreate();
                sound.play("open");
              }}
            >
              <Plus size={18} aria-hidden /> 新建任务
            </button>
          </>
        }
      >
        <div className="dl-layout">
          <section className="dl-notebook" aria-label="今日清单">
            <div className="dl-notebook-head">
              <h2>今日清单</h2>
              <div className="dl-stats">
                <span className="is-done">今日已完成 {completedCount} 项</span>
                <span className="is-doing">今日待办 {dayPendingCount} 项</span>
                {undatedTasks.length > 0 && (
                  <span className="is-wait">随时待办 {undatedPendingCount} 项</span>
                )}
                <span className="dl-percent" title="今日任务完成进度" aria-label={`今日进度 ${percent}%`}>
                  {percent}%
                </span>
              </div>
            </div>

            <div className="dl-toolbar">
              <div className="dl-toolbar-left">
                {(
                  [
                    ["all", "全部"],
                    ["pending", "待完成"],
                    ["completed", "已完成"],
                  ] as Array<[StatusFilter, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={cx("dl-mini-btn", statusFilter === value && "is-active")}
                    onClick={() => setStatusFilter(value)}
                    aria-pressed={statusFilter === value}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className={cx("dl-mini-btn", filterOpen && "is-active")}
                  onClick={() => setFilterOpen((v) => !v)}
                >
                  分类筛选 {categoryFilter !== "all" ? "· 已启用" : ""}
                </button>
              </div>
              <div className="dl-toolbar-right">
                <button type="button" className="dl-mini-btn" onClick={() => setDate(todayKey())}>
                  回到今天
                </button>
              </div>
            </div>

            {filterOpen && (
              <div className="dl-toolbar" style={{ paddingTop: 0 }}>
                <div className="dl-toolbar-left">
                  <button
                    type="button"
                    className={cx("dl-mini-btn", categoryFilter === "all" && "is-active")}
                    onClick={() => setCategoryFilter("all")}
                  >
                    全部分类
                  </button>
                  {TASK_CATEGORIES.map((category) => (
                    <button
                      key={category}
                      type="button"
                      className={cx("dl-mini-btn", categoryFilter === category && "is-active")}
                      onClick={() => setCategoryFilter(category)}
                    >
                      {CATEGORY_STICKER[category]} {TASK_CATEGORY_LABELS[category]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loading && !loaded && <div className="qp-empty">正在整理今天的任务…</div>}
            {!loading && error && !loaded && <div className="qp-empty">{error}</div>}

            {loaded && (
              <div className="dl-list">
                {!hasAny && (
                  <div className="qp-empty" style={{ minHeight: 220 }}>
                    <div>
                      {totalDay === 0 && undatedTasks.length === 0
                        ? `${formatDateLabel(date)}还没有任务`
                        : "这个筛选下暂时没有任务"}
                    </div>
                    <button type="button" className="qp-btn yellow" onClick={openCreate}>
                      <Plus size={16} aria-hidden /> 安排一件小事
                    </button>
                  </div>
                )}
                {showPending && pending.length > 0 && (
                  <div className="dl-group-label">待办 · {pending.length}</div>
                )}
                {showPending && pending.map(renderRow)}
                {showCompleted && completed.length > 0 && (
                  <div className="dl-group-label">已完成 · {completed.length}</div>
                )}
                {showCompleted && completed.map(renderRow)}

                <div className="dl-toolbar" style={{ paddingTop: 4 }}>
                  <button
                    type="button"
                    className={cx("dl-mini-btn", showTemplates && "is-active")}
                    onClick={() => setShowTemplates((v) => !v)}
                    aria-expanded={showTemplates}
                  >
                    <Repeat size={13} aria-hidden /> 重复任务模板 · {templates.length}
                  </button>
                </div>
                {showTemplates && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {templates.length === 0 && (
                      <div className="dl-footer">
                        还没有重复任务。新建任务时打开「设置为重复任务」，就能按每周几天、每 N 天等规则自动生成每天的任务实例。
                      </div>
                    )}
                    {templates.map((template) => (
                      <div key={template.id} className="dl-row" style={{ minHeight: 58 }}>
                        <span className="dl-row-main">
                          <span className="dl-row-title">{template.title}</span>
                          <span className="dl-row-sub">
                            {describeRepeat(template.repeat)} · 开始于 {template.startDate}
                          </span>
                        </span>
                        <span className="dl-row-actions">
                          <button
                            type="button"
                            className="dl-icon-btn"
                            onClick={() => {
                              setEditingTemplate(template);
                              setTemplateModalOpen(true);
                            }}
                            aria-label={`编辑重复规则：${template.title}`}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            className="dl-icon-btn is-danger"
                            onClick={() => void handleDeleteTemplate(template)}
                            aria-label={`删除重复模板：${template.title}`}
                          >
                            <Trash2 size={16} />
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <p className="dl-footer">
              勾选即可结算奖励，另有 35% 几率掉落换装部件或收藏卡。
              <br />
              随时任务不限日期，长期任务可在「长期项目」中添加。
            </p>
          </section>

          <aside className="dl-right" aria-label="打卡与奖励">
            <section className="dl-garden">
              <div className="dl-garden-art">
                <span className="dl-garden-badge">今日进度 {completedCount}/{totalDay}</span>
                <div className="dl-garden-scene" aria-hidden>
                  <span>🌻</span>
                  <span>🐰</span>
                  <span>🐻</span>
                </div>
              </div>
              <div className="dl-garden-copy">
                {totalDay === 0
                  ? "今天还没有委托，安排一件小事吧！"
                  : completedCount >= totalDay
                    ? "今日印章已经点亮，辛苦啦！"
                    : `再完成 ${totalDay - completedCount} 项，点亮今日印章！`}
              </div>
              <div className="dl-garden-stamps" aria-label={`已完成 ${completedCount} / ${totalDay}`}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <span key={i} className={cx("dl-stamp", i >= stampCount && "is-off")} aria-hidden>
                    🌼
                  </span>
                ))}
                <span className="dl-stamp" aria-hidden>
                  🪧
                </span>
              </div>
            </section>

            <section className="dl-reward">
              <div className="dl-reward-head">
                <h3>今日奖励预览</h3>
                <span className="dl-reward-rate">35% 几率掉落</span>
              </div>
              <div className="dl-reward-cards">
                <div className="dl-reward-card">
                  <img src={getCollectibleArt("c_card_focus")} alt="" draggable={false} />
                  <span>专注卡</span>
                </div>
                <div className="dl-reward-card">
                  <img src={getCollectibleArt("c_card_diligence")} alt="" draggable={false} />
                  <span>勤奋卡</span>
                </div>
                <div className="dl-reward-card">
                  <span aria-hidden style={{ fontSize: 88, lineHeight: "106px", filter: "drop-shadow(0 6px 4px rgba(100,70,30,.18))" }}>
                    🎁
                  </span>
                  <span>神秘掉落</span>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </GamePage>

      <TaskFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        task={editingTask}
        defaultDate={date}
      />
      <TaskHistoryDrawer open={Boolean(historyTask)} task={historyTask} onClose={() => setHistoryTask(null)} />
      <TaskTemplateModal
        open={templateModalOpen}
        template={editingTemplate}
        onClose={() => {
          setTemplateModalOpen(false);
          setEditingTemplate(null);
        }}
      />
    </>
  );
}
