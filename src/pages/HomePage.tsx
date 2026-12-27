import { motion } from "framer-motion";
import { LoaderCircle, Plus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { HomeMenuIcon } from "../components/home/homeMenuIcons";
import { renderAvatar } from "../assets/avatarArt";
import { MomentFormModal } from "../components/moments/MomentFormModal";
import { JournalOverlay } from "../components/room/JournalOverlay";
import { NotebookOverlay } from "../components/room/NotebookOverlay";
import { PhotoWallOverlay } from "../components/room/PhotoWallOverlay";
import { RoomOverlay } from "../components/room/RoomOverlay";
import { buildPlacedEntries, RoomScene } from "../components/room/RoomScene";
import { todayKey } from "../domain/date";
import { errorMessage } from "../domain/errors";
import { normalizeDragOrder, useDragSort } from "../hooks/useDragSort";
import { SETTING_KEYS, userRepo } from "../infra/repositories/userRepo";
import { ambient } from "../services/ambientService";
import { sound } from "../services/soundService";
import { useCollectionStore } from "../stores/useCollectionStore";
import { useAvatarStore } from "../stores/useAvatarStore";
import { useMomentStore } from "../stores/useMomentStore";
import { useProjectStore } from "../stores/useProjectStore";
import { useRoomStore } from "../stores/useRoomStore";
import { useTaskStore } from "../stores/useTaskStore";
import { toast } from "../stores/useUIStore";
import { useUserStore } from "../stores/useUserStore";
import { TASK_CATEGORY_LABELS, type RoomLayer, type Task } from "../types";
import "../styles/home-hud.css";

/** 小魔女每日励志话语：按天轮换，温柔陪伴、不施压 */
const ENCOURAGEMENTS = [
  "慢慢来，你一直在往前走呀",
  "今天也照亮自己一点点就好",
  "累了就歇一歇，我会一直在这里陪着你",
  "微小的开始，也算开始哦",
  "你比昨天又多懂了一点自己呐",
  "把大事拆成小步，慢慢做就好啦",
  "完成一件，就是了不起的一件啦",
  "记得喝水，也记得抬头看看天哦",
  "你值得慢慢来，也值得被夸奖呀",
  "每一小步，都算数哦",
  "别怕慢，只怕停下脚步呢",
  "今天的你，我会好好记下来的啦",
  "缓慢前进也是正在前进的一种方式呢",
  "风会把好的东西带来的，耐心等等看",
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
 * 全屏女巫小屋场景 + 与「打扮伙伴」同源的实时角色立绘（useAvatarStore.config → renderAvatar）；
 * 左侧木牌菜单（拖拽排序，点击「今日任务」向右展开小窗口）；
 * 右上小魔女问候 + 励志话语（个人主页入口，头像跟随个人主页设置）；左下声音/设置 icon；右下布置房间/记录此刻 icon。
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
  const today = todayKey();
  // 首页角色造型与「打扮伙伴」绑定：换装后 store 更新，首页立绘立即跟着换
  const avatarConfig = useAvatarStore((s) => s.config);
  const heroSrc = useMemo(() => renderAvatar(avatarConfig), [avatarConfig]);
  // 房间布置与首页共用 roomItems；窄屏用 contain 完整展示房间（热点不被裁掉），宽屏铺满当底图
  const roomItems = useRoomStore((s) => s.items);
  const homePlaced = useMemo(
    () => buildPlacedEntries(roomItems, owned, templates),
    [roomItems, owned, templates],
  );
  const [narrow, setNarrow] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 900px)").matches,
  );

  useEffect(() => {
    const query = window.matchMedia("(max-width: 900px)");
    const onChange = () => setNarrow(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    void useCollectionStore.getState().load();
    void useRoomStore.getState().load();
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

  // 首页即房间场景：点背景里的家具热点 → 打开对应浮层或页面
  const handleRoomLayerClick = (layer: RoomLayer) => {
    if (layer.overlay) {
      sound.play("open");
      setSoundMenuOpen(false);
      setQuestOpen(false);
      setSceneOverlay(layer.overlay);
      return;
    }
    if (layer.route) go(layer.route);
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
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const handleToggleAmbient = async () => {
    const next = !ambientEnabled;
    if (next && !ambient.isSupported()) {
      toast.error("当前浏览器不支持环境音播放哦");
      return;
    }
    // 必须在点击事件同步栈里启动，浏览器才允许 AudioContext 发声
    if (next) ambient.start();
    else ambient.stop();
    try {
      await useUserStore.getState().setAmbientEnabled(next);
      if (next) sound.play("click");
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
      <div className="hh-room-scene">
        <RoomScene
          placed={homePlaced}
          mode="home"
          fit={narrow ? "contain" : "cover"}
          heroSrc={heroSrc}
          onFurnitureClick={handleRoomLayerClick}
        />
      </div>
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
        <span className="hh-profile-avatar" aria-hidden>
          <img src="/ui/home/avatar-chibi.webp" alt="" draggable={false} />
        </span>
      </motion.button>

      {/* 左侧：挂在屋顶下的木牌菜单（屋檐 + 挂绳 + 小花 + 蝴蝶结，按钮为纸牌条） */}
      <nav className="hh-sidebar" aria-label="小屋手册">
        <span className="hh-sign-rope hh-sign-rope-l" aria-hidden />
        <span className="hh-sign-rope hh-sign-rope-r" aria-hidden />
        <div className="hh-sign">
          <svg className="hh-sign-roof" viewBox="0 0 132 72" aria-hidden focusable="false">
            <path d="M9 48 66 10l57 38v14H9Z" fill="#a5713f" stroke="#5f3d21" strokeWidth="5" strokeLinejoin="round" />
            <circle cx="66" cy="43" r="13.5" fill="#f8ecd4" stroke="#5f3d21" strokeWidth="4" />
            <circle cx="66" cy="43" r="5" fill="#d79a55" />
          </svg>
          <div className="hh-sign-board">
            <span className="hh-sign-flower hh-sign-flower-1" aria-hidden />
            <span className="hh-sign-flower hh-sign-flower-2" aria-hidden />
            <span className="hh-sign-leaf hh-sign-leaf-1" aria-hidden />
            <span className="hh-sign-leaf hh-sign-leaf-2" aria-hidden />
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
                <span className="hh-menu-icon" aria-hidden>
                  <HomeMenuIcon name={item.key} />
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

                  <button type="button" className="hh-quests-all" onClick={() => go("/daily")}>
                    全部任务 ›
                  </button>
                </motion.div>
              )}
            </div>
          ))}
            </div>
            <svg className="hh-sign-bow" viewBox="0 0 100 54" aria-hidden focusable="false">
              <path d="M47 24C30 4 10 8 12 25c1.6 13 19 13 35 3Z" fill="#c08a55" stroke="#5f3d21" strokeWidth="4" strokeLinejoin="round" />
              <path d="M53 24C70 4 90 8 88 25c-1.6 13-19 13-35 3Z" fill="#c08a55" stroke="#5f3d21" strokeWidth="4" strokeLinejoin="round" />
              <path d="M45 31c-6 8-12 13-21 17M55 31c6 8 12 13 21 17" fill="none" stroke="#5f3d21" strokeWidth="4" strokeLinecap="round" />
              <ellipse cx="50" cy="27" rx="9" ry="8" fill="#d9a46c" stroke="#5f3d21" strokeWidth="4" />
            </svg>
          </div>
        </div>
      </nav>

      {questOpen && (
        <div className="hh-quest-backdrop" aria-hidden onClick={() => setQuestOpen(false)} />
      )}

      {/* 左下 icon：声音 / 设置 */}
      <div className="hh-corner-left">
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
          >
            <img
              src={ambientEnabled || soundEnabled ? "/ui/home/icon-sound-on.webp" : "/ui/home/icon-sound-off.webp"}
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
                  <small>细雨 · 鸟鸣 · 写字 · 炉火 · 溪水</small>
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
          <img src="/ui/home/icon-settings.webp" alt="" draggable={false} />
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
          <img src="/ui/home/icon-record.webp" alt="" draggable={false} />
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
