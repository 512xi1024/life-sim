import { motion } from "framer-motion";
import { LoaderCircle, Plus, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { HAIR_STYLES, renderAvatar } from "../assets/avatarArt";
import { MomentFormModal } from "../components/moments/MomentFormModal";
import { JournalOverlay } from "../components/room/JournalOverlay";
import { NotebookOverlay } from "../components/room/NotebookOverlay";
import { PhotoWallOverlay } from "../components/room/PhotoWallOverlay";
import { RoomOverlay } from "../components/room/RoomOverlay";
import { todayKey } from "../domain/date";
import { errorMessage } from "../domain/errors";
import { normalizeDragOrder, useDragSort } from "../hooks/useDragSort";
import { SETTING_KEYS, userRepo } from "../infra/repositories/userRepo";
import { ambient } from "../services/ambientService";
import { sound } from "../services/soundService";
import { useAvatarStore } from "../stores/useAvatarStore";
import { useCollectionStore } from "../stores/useCollectionStore";
import { useMomentStore } from "../stores/useMomentStore";
import { usePresenceStore } from "../stores/usePresenceStore";
import { useProjectStore } from "../stores/useProjectStore";
import { useTaskStore } from "../stores/useTaskStore";
import { toast } from "../stores/useUIStore";
import { useUserStore } from "../stores/useUserStore";
import { TASK_CATEGORY_LABELS, type Task } from "../types";
import "../styles/home-hud.css";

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

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return "夜深了";
  if (hour < 11) return "早上好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

/** 左侧菜单默认顺序（拖拽排序后存 settings.homeMenuOrder，缺项/新增项由此兜底） */
const DEFAULT_MENU_ORDER = [
  "daily",
  "study",
  "notebook",
  "journal",
  "projects",
  "moments",
  "collection",
  "photowall",
  "dressup",
  "friends",
];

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
 * 首页 游戏 HUD（按用户参考图重做）：
 * 全屏女巫小屋场景；左侧锈橙色异形月牙色块 + 灰色条状菜单（点击「今日任务」向右展开小窗口）；
 * 右上小魔女问候 + 励志话语（个人主页入口）；左下伙伴/声音/设置 icon；右下布置房间/记录此刻 icon。
 */
export function HomePage() {
  const navigate = useNavigate();
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [momentFormOpen, setMomentFormOpen] = useState(false);
  const [sceneOverlay, setSceneOverlay] = useState<"notebook" | "journal" | "photowall" | null>(null);
  const [roomOpen, setRoomOpen] = useState(false);
  const [soundMenuOpen, setSoundMenuOpen] = useState(false);
  const [questOpen, setQuestOpen] = useState(false);
  const [menuOrder, setMenuOrder] = useState<string[]>(DEFAULT_MENU_ORDER);
  const soundWrapRef = useRef<HTMLDivElement>(null);
  const questWrapRef = useRef<HTMLDivElement>(null);
  const toggleLockRef = useRef(0);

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
  const petEnabled = usePresenceStore((s) => s.enabled);

  const today = todayKey();
  const avatarUrl = useMemo(() => renderAvatar(avatarConfig, 320), [avatarConfig]);
  const hairstyleName = useMemo(
    () => HAIR_STYLES.find((h) => h.id === avatarConfig.hairStyle)?.name ?? "伙伴",
    [avatarConfig.hairStyle],
  );

  useEffect(() => {
    void useCollectionStore.getState().load();
    void useTaskStore.getState().loadForDate(today).catch(() => undefined);
    void useMomentStore.getState().load({});
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
    void useUserStore.getState().loadStats().catch(() => undefined);
  }, [today]);

  // 读取上次拖拽排序保存的左侧菜单顺序（未知 key 丢弃、新增 key 补到末尾）
  useEffect(() => {
    let cancelled = false;
    void userRepo
      .getSetting<unknown>(SETTING_KEYS.homeMenuOrder)
      .then((saved) => {
        if (cancelled || !saved) return;
        setMenuOrder(normalizeDragOrder(DEFAULT_MENU_ORDER, saved));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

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

  // 点击今日任务小窗口外部 / 按 Esc 时收起
  useEffect(() => {
    if (!questOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && questWrapRef.current?.contains(target)) return;
      setQuestOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuestOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [questOpen]);

  const todayTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === today).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [tasks, today],
  );
  const pendingToday = todayTasks.filter((t) => t.status === "pending");
  const doneToday = todayTasks.filter((t) => t.status === "completed");
  const questTasks = [...pendingToday, ...doneToday].slice(0, 6);
  const activeProjects = projects.filter((p) => p.status === "active");
  const ownedCount = owned.length;
  const templatesTotal = templates.length;
  const questRatio = todayTasks.length ? doneToday.length / todayTasks.length : 0;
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
    // 防连点：任务状态切换过程未结束，或距离上一次点击不足 450ms 时忽略第二次点击
    const now = Date.now();
    if (busyTaskId || now - toggleLockRef.current < 450) return;
    toggleLockRef.current = now;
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

  const menuItems: Array<{
    key: string;
    label: string;
    badge?: string;
    onClick: () => void;
  }> = [
    {
      key: "daily",
      label: "今日任务",
      badge: pendingToday.length ? String(pendingToday.length) : undefined,
      onClick: () => {
        sound.play("click");
        setSoundMenuOpen(false);
        setQuestOpen((v) => !v);
      },
    },
    { key: "study", label: "线上自习室", onClick: () => go("/study") },
    {
      key: "notebook",
      label: "随笔手账",
      onClick: () => {
        sound.play("open");
        setSceneOverlay("notebook");
      },
    },
    {
      key: "journal",
      label: "魔女日记",
      onClick: () => {
        sound.play("open");
        setSceneOverlay("journal");
      },
    },
    {
      key: "projects",
      label: "长期项目",
      badge: activeProjects.length ? String(activeProjects.length) : undefined,
      onClick: () => go("/projects"),
    },
    {
      key: "moments",
      label: "生活瞬间",
      badge: moments.length ? String(moments.length) : undefined,
      onClick: () => go("/moments"),
    },
    {
      key: "collection",
      label: "收藏图鉴",
      badge: `${ownedCount}/${templatesTotal}`,
      onClick: () => go("/collection"),
    },
    {
      key: "photowall",
      label: "照片墙",
      onClick: () => {
        sound.play("open");
        setSceneOverlay("photowall");
      },
    },
    { key: "dressup", label: "打扮伙伴", onClick: () => go("/dressup") },
    { key: "friends", label: "好友拜访", onClick: () => go("/friends") },
  ];

  const handleMenuReorder = (nextOrder: string[]) => {
    const normalized = normalizeDragOrder(DEFAULT_MENU_ORDER, nextOrder);
    setMenuOrder(normalized);
    void userRepo.setSetting(SETTING_KEYS.homeMenuOrder, normalized).catch(() => undefined);
  };

  const dragSort = useDragSort({
    items: menuItems,
    order: menuOrder,
    onReorder: handleMenuReorder,
    onDragStart: () => {
      setQuestOpen(false);
      setSoundMenuOpen(false);
    },
  });

  // 按保存的顺序渲染；菜单项集合变化（缺项/新增）时由 normalizeDragOrder 兜底
  const menuByKey = new Map(menuItems.map((item) => [item.key, item]));
  const orderedMenuItems = menuOrder
    .map((key) => menuByKey.get(key))
    .filter((item): item is (typeof menuItems)[number] => item !== undefined);

  const now = new Date();

  return (
    <div className="hh-home">
      <div className="hh-backdrop" aria-hidden>
        <img src="/ui/home/bg-cottage.webp" alt="" draggable={false} />
      </div>
      <img
        className="hh-hero-character"
        src="/ui/home/hero-girl-a93cc1e7.webp"
        alt=""
        draggable={false}
        aria-hidden
      />
      <p className="hh-sr-only" role="status" aria-live="polite" aria-atomic="true">
        {dragSort.liveMessage}
      </p>

      {/* 右上：小魔女的每日问候 + 励志话语（个人主页入口） */}
      <motion.button
        type="button"
        className="hh-profile"
        whileTap={{ scale: 0.98 }}
        onClick={() => go("/profile")}
        aria-label="打开个人主页"
      >
        <span className="hh-profile-text">
          <span className="hh-profile-name">
            {profile?.nickname || "小屋主人"}
            <em className="hh-profile-lv">Lv.{level}</em>
          </span>
          <span className="hh-profile-greeting">
            {greeting()} · {now.getMonth() + 1}月{now.getDate()}日
          </span>
          <span className="hh-profile-quote">「{encouragement}」</span>
        </span>
        <span className="hh-profile-avatar">
          <img src={avatarUrl} alt="" draggable={false} />
        </span>
      </motion.button>

      {/* 左侧：锈橙异形月牙色块（右缘内凹大圆弧）+ 灰色条状菜单 */}
      <nav className="hh-sidebar" aria-label="小屋手册">
        <svg className="hh-sidebar-shape" viewBox="0 0 500 900" preserveAspectRatio="none" aria-hidden focusable="false">
          <defs>
            <linearGradient id="hh-sidebar-grad" x1="0" y1="0" x2="0.7" y2="1">
              <stop offset="0" stopColor="#c16327" />
              <stop offset="0.55" stopColor="#b8571f" />
              <stop offset="1" stopColor="#a94a18" />
            </linearGradient>
          </defs>
          <path d="M0 0 H500 A938 938 0 0 0 500 900 H0 Z" fill="url(#hh-sidebar-grad)" />
        </svg>
        <div className="hh-sidebar-list" ref={dragSort.listRef}>
          {orderedMenuItems.map((item) => (
            <div
              key={item.key}
              className="hh-menu-wrap"
              data-key={item.key}
              ref={item.key === "daily" ? questWrapRef : undefined}
            >
              <button
                ref={dragSort.getCardRef(item.key)}
                type="button"
                className={`hh-menu-item${item.key === "daily" && questOpen ? " is-open" : ""}`}
                data-key={item.key}
                onClick={() => {
                  if (dragSort.shouldSuppressClick()) return;
                  item.onClick();
                }}
                onPointerDown={(event) => dragSort.onItemPointerDown(item.key, event)}
                onKeyDown={(event) => dragSort.onItemKeyDown(item.key, event)}
                aria-grabbed={dragSort.draggingKey === item.key}
                aria-expanded={item.key === "daily" ? questOpen : undefined}
                aria-haspopup={item.key === "daily" ? "dialog" : undefined}
                title="按住拖动排序，Alt+↑/↓ 也可移动"
              >
                <span className="hh-menu-grip" aria-hidden>
                  ⠿
                </span>
                <span className="hh-menu-label">{item.label}</span>
                {item.badge !== undefined && <span className="hh-menu-count">{item.badge}</span>}
              </button>

              {item.key === "daily" && questOpen && (
                <motion.div
                  className="hh-quest-pop"
                  role="dialog"
                  aria-label="今日任务"
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.16 }}
                >
                  <div className="hh-quests-head">
                    <span className="hh-quests-title">今日任务</span>
                    <span className="hh-quests-right">
                      <span className="hh-quests-count">
                        {doneToday.length} / {todayTasks.length}
                      </span>
                      <button
                        type="button"
                        className="hh-quest-close"
                        onClick={() => setQuestOpen(false)}
                        aria-label="关闭今日任务"
                      >
                        <X size={15} aria-hidden />
                      </button>
                    </span>
                  </div>
                  <div className="hh-quests-bar" aria-hidden>
                    <span style={{ width: `${Math.round(questRatio * 100)}%` }} />
                  </div>

                  {!tasksLoaded && <p className="hh-quests-empty">正在整理今天的任务…</p>}
                  {tasksLoaded && todayTasks.length === 0 && (
                    <div className="hh-quests-empty">
                      <p>今天还没有任务</p>
                      <button type="button" className="hh-quests-empty-btn" onClick={() => go("/daily")}>
                        <Plus size={15} aria-hidden />
                        去安排一件小事
                      </button>
                    </div>
                  )}
                  {tasksLoaded && todayTasks.length > 0 && (
                    <ul className="hh-quest-list">
                      {questTasks.map((task) => {
                        const done = task.status === "completed";
                        const busy = busyTaskId === task.id;
                        return (
                          <li key={task.id}>
                            <div className={`hh-quest-item${done ? " is-done" : ""}`}>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleToggleTask(task)}
                                aria-pressed={done}
                                aria-label={done ? `撤销完成：${task.title}` : `完成任务：${task.title}`}
                                className={`hh-quest-check${done ? " is-done" : ""}`}
                              >
                                {busy ? (
                                  <LoaderCircle size={14} className="animate-spin" aria-hidden />
                                ) : done ? (
                                  "✓"
                                ) : null}
                              </button>
                              <span className="hh-quest-title" title={task.title}>
                                {task.title}
                              </span>
                              <span className="hh-quest-chip" data-cat={task.category}>
                                {questChipLabel(task)}
                              </span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="hh-drop-hint">
                    <Sparkles size={15} aria-hidden />
                    <span>完成番茄钟专注，即可掉落换装部件、收藏品与家具 ✦</span>
                  </div>
                  <button type="button" className="hh-quests-all" onClick={() => go("/daily")}>
                    全部任务 ›
                  </button>
                </motion.div>
              )}
            </div>
          ))}
        </div>
      </nav>

      {questOpen && (
        <div className="hh-quest-backdrop" aria-hidden onClick={() => setQuestOpen(false)} />
      )}

      {/* 左下 icon：伙伴 / 声音 / 设置 */}
      <div className="hh-corner-left">
        <motion.button
          type="button"
          className="hh-corner-btn hh-corner-partner"
          whileTap={{ scale: 0.9 }}
          onClick={() => go("/dressup")}
          aria-label={`你的伙伴（${hairstyleName}），${petEnabled ? "桌面宠物陪伴中" : "点击去打扮"}`}
          title={`你的伙伴 · ${hairstyleName} · 去打扮`}
        >
          <img src={avatarUrl} alt="" draggable={false} />
        </motion.button>

        <div className="hh-sound-wrap" ref={soundWrapRef}>
          <button
            type="button"
            className={`hh-corner-btn is-icon${!ambientEnabled && !soundEnabled ? " is-dim" : ""}`}
            onClick={() => {
              sound.play("click");
              setSoundMenuOpen((v) => !v);
            }}
            aria-label="声音设置"
            aria-expanded={soundMenuOpen}
            aria-pressed={ambientEnabled || soundEnabled}
            title={ambientEnabled || soundEnabled ? "声音已开启 · 声音设置" : "声音已关闭 · 声音设置"}
          >
            <img
              src={ambientEnabled || soundEnabled ? "/ui/home/icon-sound-on.png" : "/ui/home/icon-sound-off.png"}
              alt=""
              draggable={false}
            />
          </button>
          {soundMenuOpen && (
            <div className="hh-sound-pop" role="dialog" aria-label="声音设置">
              <button
                type="button"
                className="hh-sound-row"
                role="switch"
                aria-checked={ambientEnabled}
                onClick={() => void handleToggleAmbient()}
              >
                <span className="hh-sound-row-text">
                  <strong>白噪音</strong>
                  <small>鸟鸣 · 虫鸣 · 风过林梢</small>
                </span>
                <span className={`hh-switch${ambientEnabled ? " is-on" : ""}`} aria-hidden>
                  <span />
                </span>
              </button>
              <button
                type="button"
                className="hh-sound-row"
                role="switch"
                aria-checked={soundEnabled}
                onClick={() => void handleToggleSound()}
              >
                <span className="hh-sound-row-text">
                  <strong>操作音效</strong>
                  <small>点击与完成提示音</small>
                </span>
                <span className={`hh-switch${soundEnabled ? " is-on" : ""}`} aria-hidden>
                  <span />
                </span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className="hh-corner-btn is-icon"
          onClick={() => go("/settings")}
          aria-label="设置与备份"
          title="设置与备份"
        >
          <img src="/ui/home/icon-settings.png" alt="" draggable={false} />
        </button>
      </div>

      {/* 右下 icon：布置房间 / 记录此刻 */}
      <div className="hh-corner-right">
        <motion.button
          type="button"
          className="hh-corner-btn is-icon"
          whileTap={{ scale: 0.9 }}
          onClick={() => {
            sound.play("open");
            setRoomOpen(true);
          }}
          aria-label="布置房间"
          title="布置房间"
        >
          <img src="/ui/home/icon-room.svg" alt="" draggable={false} />
        </motion.button>
        <motion.button
          type="button"
          className="hh-corner-btn is-icon"
          whileTap={{ scale: 0.9 }}
          onClick={() => {
            sound.play("click");
            setMomentFormOpen(true);
          }}
          aria-label="记录此刻"
          title="记录此刻"
        >
          <img src="/ui/home/icon-record.png" alt="" draggable={false} />
        </motion.button>
      </div>

      {/* 浮层：随笔手账 / 魔女日记 / 照片墙 / 记录此刻 / 布置房间 */}
      <NotebookOverlay open={sceneOverlay === "notebook"} onClose={() => setSceneOverlay(null)} />
      <JournalOverlay open={sceneOverlay === "journal"} onClose={() => setSceneOverlay(null)} />
      <PhotoWallOverlay open={sceneOverlay === "photowall"} onClose={() => setSceneOverlay(null)} />
      <MomentFormModal
        open={momentFormOpen}
        entry={null}
        onClose={() => setMomentFormOpen(false)}
        onSaved={() => {
          void useMomentStore.getState().refresh();
        }}
      />
      <RoomOverlay open={roomOpen} onClose={() => setRoomOpen(false)} />
    </div>
  );
}
