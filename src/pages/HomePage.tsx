import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Camera,
  Feather,
  Images,
  ListTodo,
  LoaderCircle,
  Plus,
  ScrollText,
  Settings,
  Sparkles,
  Target,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { renderAvatar } from "../assets/avatarArt";
import { MomentFormModal } from "../components/moments/MomentFormModal";
import { JournalOverlay } from "../components/room/JournalOverlay";
import { NotebookOverlay } from "../components/room/NotebookOverlay";
import { todayKey } from "../domain/date";
import { errorMessage } from "../domain/errors";
import { ambient } from "../services/ambientService";
import { sound } from "../services/soundService";
import { useAvatarStore } from "../stores/useAvatarStore";
import { useCollectionStore } from "../stores/useCollectionStore";
import { useMomentStore } from "../stores/useMomentStore";
import { useProjectStore } from "../stores/useProjectStore";
import { useTaskStore } from "../stores/useTaskStore";
import { toast } from "../stores/useUIStore";
import { useUserStore } from "../stores/useUserStore";
import { TASK_CATEGORY_LABELS, type Task } from "../types";

/** 小魔女每日励志话语：按天轮换，温柔陪伴、不施压 */
const ENCOURAGEMENTS = [
  "慢慢来，你一直在往前走呀。",
  "今天也照亮自己一点点就好。",
  "累了就歇一歇，我会在这里陪着你。",
  "微小的开始，也算开始。",
  "你比昨天又多懂了一点自己。",
  "把大事拆成小步，慢慢做就好。",
  "完成一件，就是了不起的一件。",
  "记得喝水，也记得抬头看看天。",
  "你值得慢慢来，也值得被夸奖。",
  "每一小步，都算数。",
  "别怕慢，只怕停下脚步。",
  "今天的你，我会好好记下来。",
  "休息，也是正在前进的一种方式。",
  "风会把好的东西带来的，耐心等等看。",
];

const QUEST_SEGMENTS = 5;

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return "夜深了";
  if (hour < 11) return "早上好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

function questChipLabel(task: Task): string {
  const base = TASK_CATEGORY_LABELS[task.category];
  return task.status === "completed" ? `${base} · 已完成` : base;
}

function levelFromStats(
  stats: {
    tasksCompleted: number;
    moments: number;
    nodesExplored: number;
    projectsArchived: number;
  } | null,
  ownedCount: number,
): number {
  if (!stats) return 1;
  const xp =
    stats.tasksCompleted * 2 +
    stats.moments * 3 +
    stats.nodesExplored * 4 +
    stats.projectsArchived * 8 +
    ownedCount * 2;
  return Math.min(99, 1 + Math.floor(Math.sqrt(xp / 3)));
}

/**
 * 首页：游戏式主中心（参考抽卡屏布局）。
 *
 * 左列：今日任务（可展开小窗）/ 线上自习室 / 随笔手账 / 魔女日记 / 长期项目；
 * 右列：个人主页入口（小魔女每日问候＋励志话语）/ 生活瞬间 / 收藏图鉴 / 好友摆放；
 * 中央：主视觉占位舞台（先用 CSS + 伙伴形象占位，之后替换成图片）；
 * 左下：只保留声音与设置。
 *
 * 原「我的小屋」房间场景（布置房间 / 摆放收藏品 / 3D 房间 / 照片墙）暂从首页移开，
 * 相关组件与数据层保留，待确认去向后再接回。
 */
export function HomePage() {
  const navigate = useNavigate();
  const [questOpen, setQuestOpen] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [momentFormOpen, setMomentFormOpen] = useState(false);
  const [sceneOverlay, setSceneOverlay] = useState<"notebook" | "journal" | null>(null);
  const [soundMenuOpen, setSoundMenuOpen] = useState(false);
  const soundWrapRef = useRef<HTMLDivElement>(null);

  const owned = useCollectionStore((s) => s.owned);
  const templates = useCollectionStore((s) => s.templates);
  const tasks = useTaskStore((s) => s.tasks);
  const tasksLoaded = useTaskStore((s) => s.loaded);
  const moments = useMomentStore((s) => s.entries);
  const projects = useProjectStore((s) => s.projects);
  const profile = useUserStore((s) => s.profile);
  const stats = useUserStore((s) => s.stats);
  const soundEnabled = useUserStore((s) => s.soundEnabled);
  const ambientEnabled = useUserStore((s) => s.ambientEnabled);
  const avatarConfig = useAvatarStore((s) => s.config);

  const today = todayKey();
  const avatarUrl = useMemo(() => renderAvatar(avatarConfig, 320), [avatarConfig]);

  useEffect(() => {
    void useCollectionStore.getState().load();
    void useTaskStore.getState().loadForDate(today).catch(() => undefined);
    void useMomentStore.getState().load({});
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
    void useUserStore.getState().loadStats().catch(() => undefined);
  }, [today]);

  // 点击声音菜单外部时收起
  useEffect(() => {
    if (!soundMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && soundWrapRef.current?.contains(target)) return;
      setSoundMenuOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [soundMenuOpen]);

  const todayTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === today).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [tasks, today],
  );
  const pendingToday = todayTasks.filter((t) => t.status === "pending");
  const doneToday = todayTasks.filter((t) => t.status === "completed");
  const questTasks = [...pendingToday, ...doneToday].slice(0, 5);
  const activeProjects = projects.filter((p) => p.status === "active");
  const ownedCount = owned.length;
  const templatesTotal = templates.length;
  const questRatio = todayTasks.length ? doneToday.length / todayTasks.length : 0;
  const questFilled = Math.min(QUEST_SEGMENTS, Math.round(questRatio * QUEST_SEGMENTS));
  const level = useMemo(() => levelFromStats(stats, ownedCount), [stats, ownedCount]);

  const encouragement = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86_400_000);
    return ENCOURAGEMENTS[dayOfYear % ENCOURAGEMENTS.length] ?? ENCOURAGEMENTS[0]!;
  }, [today]);

  const go = (path: string) => {
    sound.play("open");
    setSoundMenuOpen(false);
    setQuestOpen(false);
    navigate(path);
  };

  const handleToggleTask = async (task: Task) => {
    if (busyTaskId) return;
    setBusyTaskId(task.id);
    try {
      if (task.status === "completed") {
        await useTaskStore.getState().reopenTask(task.id);
        sound.play("toggle");
        toast.info("已撤销完成，可以在完成历史里看到记录");
      } else {
        await useTaskStore.getState().completeTask(task.id);
        sound.play("complete");
      }
      void useUserStore.getState().loadStats().catch(() => undefined);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleToggleSound = async () => {
    const next = !soundEnabled;
    try {
      await useUserStore.getState().setSoundEnabled(next);
      if (next) sound.play("click");
      toast.info(next ? "音效已开启" : "音效已关闭");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleToggleAmbient = async () => {
    const next = !ambientEnabled;
    if (next && !ambient.isSupported()) {
      toast.error("当前浏览器不支持环境音播放");
      return;
    }
    // 必须在点击事件同步栈里启动，浏览器才允许 AudioContext 发声
    if (next) ambient.start();
    else ambient.stop();
    try {
      await useUserStore.getState().setAmbientEnabled(next);
      if (next) sound.play("click");
      toast.info(next ? "白噪音已开启 · 鸟鸣 / 虫鸣 / 风过林梢" : "白噪音已关闭");
    } catch (error) {
      if (next) ambient.stop();
      else ambient.start();
      toast.error(errorMessage(error));
    }
  };

  const leftItems = [
    {
      key: "task",
      label: "今日任务",
      Icon: ListTodo,
      badge: pendingToday.length ? String(pendingToday.length) : undefined,
      onClick: () => {
        sound.play("click");
        setQuestOpen((v) => !v);
      },
    },
    { key: "study", label: "线上自习室", Icon: BookOpen, onClick: () => go("/study") },
    {
      key: "notebook",
      label: "随笔手账",
      Icon: Feather,
      onClick: () => {
        sound.play("open");
        setSceneOverlay("notebook");
      },
    },
    {
      key: "journal",
      label: "魔女日记",
      Icon: ScrollText,
      onClick: () => {
        sound.play("open");
        setSceneOverlay("journal");
      },
    },
    {
      key: "projects",
      label: "长期项目",
      Icon: Target,
      badge: activeProjects.length ? String(activeProjects.length) : undefined,
      onClick: () => go("/projects"),
    },
  ];

  const rightItems = [
    {
      key: "moments",
      label: "生活瞬间",
      Icon: Images,
      badge: moments.length ? String(moments.length) : undefined,
      onClick: () => go("/moments"),
    },
    {
      key: "collection",
      label: "收藏图鉴",
      Icon: Sparkles,
      badge: `${ownedCount}/${templatesTotal}`,
      onClick: () => go("/collection"),
    },
    { key: "friends", label: "好友摆放", Icon: Users, onClick: () => go("/friends") },
  ];

  return (
    <div className="hub-home">
      <div className="hub-backdrop" aria-hidden />

      {/* 左列：功能入口 */}
      <nav className="hub-left" aria-label="主菜单">
        {leftItems.map((item) => {
          const Icon = item.Icon;
          return (
            <div className="hub-left-item" key={item.key}>
              <motion.button
                type="button"
                className={`hub-card${item.key === "task" && questOpen ? " is-active" : ""}`}
                whileTap={{ scale: 0.97 }}
                onClick={item.onClick}
                aria-expanded={item.key === "task" ? questOpen : undefined}
              >
                <span className="hub-card-icon">
                  <Icon size={22} strokeWidth={2.1} aria-hidden />
                </span>
                <span className="hub-card-label">{item.label}</span>
                {item.badge !== undefined && <span className="hub-card-badge">{item.badge}</span>}
              </motion.button>

              {/* 今日任务：展开成小窗口 */}
              {item.key === "task" && (
                <AnimatePresence>
                  {questOpen && (
                    <motion.div
                      className="hub-task-pop"
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      transition={{ duration: 0.16 }}
                      role="dialog"
                      aria-label="今日任务"
                    >
                      <div className="hub-task-head">
                        <span className="hub-task-title">今日任务</span>
                        <span className="hub-task-count">
                          {doneToday.length} / {todayTasks.length}
                        </span>
                      </div>
                      <div className="hub-task-segments" aria-hidden>
                        {Array.from({ length: QUEST_SEGMENTS }, (_, index) => (
                          <span key={index} className={index < questFilled ? "is-done" : undefined} />
                        ))}
                      </div>

                      {!tasksLoaded && <p className="hub-task-empty">正在整理今天的任务…</p>}
                      {tasksLoaded && todayTasks.length === 0 && (
                        <div className="hub-task-empty">
                          <p>今天还没有任务</p>
                          <button type="button" className="hub-task-empty-btn" onClick={() => go("/daily")}>
                            <Plus size={15} aria-hidden />
                            去安排一件小事
                          </button>
                        </div>
                      )}
                      {tasksLoaded && todayTasks.length > 0 && (
                        <ul className="hub-task-list">
                          {questTasks.map((task) => {
                            const done = task.status === "completed";
                            const busy = busyTaskId === task.id;
                            return (
                              <li key={task.id}>
                                <div className={`hub-task-item${done ? " is-done" : ""}`}>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleToggleTask(task)}
                                    aria-pressed={done}
                                    aria-label={done ? `撤销完成：${task.title}` : `完成任务：${task.title}`}
                                    className={`hub-task-check${done ? " is-done" : ""}`}
                                  >
                                    {busy ? (
                                      <LoaderCircle size={15} className="animate-spin" aria-hidden />
                                    ) : done ? (
                                      "✓"
                                    ) : null}
                                  </button>
                                  <span className="hub-task-item-title" title={task.title}>
                                    {task.title}
                                  </span>
                                  <span className="hub-task-chip" data-cat={task.category}>
                                    {questChipLabel(task)}
                                  </span>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      <button type="button" className="hub-task-all" onClick={() => go("/daily")}>
                        全部任务 ›
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </div>
          );
        })}
      </nav>

      {/* 中央：主视觉占位舞台（之后替换成图片） */}
      <div className="hub-stage">
        <div className="hub-stage-glow" aria-hidden />
        <button
          type="button"
          className="hub-stage-avatar"
          onClick={() => go("/dressup")}
          title="打理伙伴形象"
          aria-label="打理伙伴形象（换装）"
        >
          <img src={avatarUrl} alt="你的伙伴" draggable={false} />
        </button>
        <p className="hub-stage-hint">主视觉占位 · 稍后替换成图片</p>
        <button
          type="button"
          className="hub-record"
          onClick={() => {
            sound.play("click");
            setMomentFormOpen(true);
          }}
        >
          <Camera size={17} aria-hidden />
          记录此刻
        </button>
      </div>

      {/* 右列：个人与收藏入口 */}
      <aside className="hub-right">
        <motion.button
          type="button"
          className="hub-profile"
          whileTap={{ scale: 0.98 }}
          onClick={() => go("/profile")}
          aria-label="打开个人主页"
        >
          <span className="hub-profile-avatar">
            <img src={avatarUrl} alt="" draggable={false} />
          </span>
          <span className="hub-profile-text">
            <span className="hub-profile-name">
              {profile?.nickname || "小屋主人"}
              <em className="hub-profile-lv">Lv.{level}</em>
            </span>
            <span className="hub-profile-greeting">{greeting()}，小魔女有一句话想说——</span>
            <span className="hub-profile-enc">{encouragement}</span>
          </span>
        </motion.button>

        {rightItems.map((item) => {
          const Icon = item.Icon;
          return (
            <motion.button
              type="button"
              className="hub-card"
              key={item.key}
              whileTap={{ scale: 0.97 }}
              onClick={item.onClick}
            >
              <span className="hub-card-icon">
                <Icon size={22} strokeWidth={2.1} aria-hidden />
              </span>
              <span className="hub-card-label">{item.label}</span>
              {item.badge !== undefined && <span className="hub-card-badge">{item.badge}</span>}
            </motion.button>
          );
        })}
      </aside>

      {/* 左下：只保留声音与设置 */}
      <div className="hub-bottom">
        <div className="hub-sound-wrap" ref={soundWrapRef}>
          <button
            type="button"
            className={`hub-round${!ambientEnabled && !soundEnabled ? " is-off" : ""}`}
            onClick={() => {
              sound.play("click");
              setSoundMenuOpen((v) => !v);
            }}
            aria-label="声音设置"
            aria-expanded={soundMenuOpen}
            title="声音设置"
          >
            {soundEnabled || ambientEnabled ? <Volume2 size={20} aria-hidden /> : <VolumeX size={20} aria-hidden />}
          </button>
          {soundMenuOpen && (
            <div className="hub-sound-pop" role="dialog" aria-label="声音设置">
              <button
                type="button"
                className="hub-sound-row"
                role="switch"
                aria-checked={ambientEnabled}
                onClick={() => void handleToggleAmbient()}
              >
                <span className="hub-sound-row-text">
                  <strong>白噪音</strong>
                  <small>鸟鸣 · 虫鸣 · 风过林梢</small>
                </span>
                <span className={`hub-switch${ambientEnabled ? " is-on" : ""}`} aria-hidden>
                  <span />
                </span>
              </button>
              <button
                type="button"
                className="hub-sound-row"
                role="switch"
                aria-checked={soundEnabled}
                onClick={() => void handleToggleSound()}
              >
                <span className="hub-sound-row-text">
                  <strong>操作音效</strong>
                  <small>点击与完成提示音</small>
                </span>
                <span className={`hub-switch${soundEnabled ? " is-on" : ""}`} aria-hidden>
                  <span />
                </span>
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          className="hub-round"
          onClick={() => go("/settings")}
          aria-label="设置与备份"
          title="设置与备份"
        >
          <Settings size={20} aria-hidden />
        </button>
      </div>

      {/* 浮层：随笔手账 / 魔女日记 / 记录此刻 */}
      <NotebookOverlay open={sceneOverlay === "notebook"} onClose={() => setSceneOverlay(null)} />
      <JournalOverlay open={sceneOverlay === "journal"} onClose={() => setSceneOverlay(null)} />
      <MomentFormModal
        open={momentFormOpen}
        entry={null}
        onClose={() => setMomentFormOpen(false)}
        onSaved={() => {
          void useMomentStore.getState().refresh();
        }}
      />
    </div>
  );
}