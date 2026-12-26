import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Box, Camera, Feather, LoaderCircle, Plus, ScrollText } from "lucide-react";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { renderAvatar } from "../assets/avatarArt";
import { SlotPickerModal } from "../components/collection/SlotPickerModal";
import { Button } from "../components/common/Button";
import { FileImage } from "../components/common/FileImage";
import { Modal } from "../components/common/Modal";
import { ErrorState, LoadingState } from "../components/common/States";
import { HomeIcon, type HomeIconName } from "../components/home/homeIcons";
import {
  HOME_INTERACTION_SPOTS,
  HOME_SLOT_SPOTS,
  getHomeSlotSpot,
  type HomeInteractionId,
  type HomeSlotSpot,
} from "../components/home/homeSlots";
import { MomentFormModal } from "../components/moments/MomentFormModal";
import { JournalOverlay } from "../components/room/JournalOverlay";
import { NotebookOverlay } from "../components/room/NotebookOverlay";
import { PhotoWallOverlay } from "../components/room/PhotoWallOverlay";
import { hasWebGL } from "../components/room3d/webgl";
import { todayKey } from "../domain/date";
import { errorMessage } from "../domain/errors";
import type { MomentEntry } from "../services/momentService";
import { ambient } from "../services/ambientService";
import { sound } from "../services/soundService";
import { useAvatarStore } from "../stores/useAvatarStore";
import { useCollectionStore } from "../stores/useCollectionStore";
import { useMomentStore } from "../stores/useMomentStore";
import { useProjectStore } from "../stores/useProjectStore";
import { useRoomStore } from "../stores/useRoomStore";
import { useTaskStore } from "../stores/useTaskStore";
import { toast } from "../stores/useUIStore";
import { useUserStore } from "../stores/useUserStore";
import { TASK_CATEGORY_LABELS, type RoomSlot, type Task } from "../types";

/** 3D 房间：懒加载，three.js 不进主包 */
const Room3DStage = lazy(() => import("../components/room3d/Room3DStage"));

/** 3D 房间里点家具 → 打开对应的功能页 */
const FURNITURE_ROUTES: Record<string, string> = {
  desk: "/daily",
  bookshelf: "/projects",
  fireplace: "/collection",
  door: "/friends",
};

/** 场景交互物 → 图标 */
const HOTSPOT_ICONS = {
  notebook: Feather,
  photoWall: Camera,
  journal: ScrollText,
} as const;

const ROOM3D_PREF_KEY = "home-room3d";

interface PlacedEntry {
  slotId: string;
  templateId: string;
  name: string;
  imageUrl: string;
}

interface HandbookItem {
  icon: HomeIconName;
  label: string;
  to: string;
  badge?: string;
  wideBadge?: boolean;
  active?: boolean;
}

const CABIN_WIDTH = 1600;
const CABIN_HEIGHT = 900;
const MOBILE_QUERY = "(max-width: 900px), (orientation: portrait)";
const QUEST_SEGMENTS = 5;
const BURST_ANGLES = [-150, -120, -95, -70, -45, -20, 10, 35, 60, 85];

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return "夜深了";
  if (hour < 11) return "早上好";
  if (hour < 14) return "中午好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

function toRoomSlot(spot: HomeSlotSpot): RoomSlot {
  return { id: spot.id, type: spot.type, label: spot.label, x: 0, y: 0, width: 0, height: 0 };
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
 * 首页：Figma「我的小屋 · 暖阳花房」布局。
 *
 * 桌面端按 1600×900 设计稿等比缩放；窄屏/竖屏改为纵向流式布局。
 * 背景与图标在 `public/ui/home/`，展示位坐标在 `components/home/homeSlots.ts`，
 * 图标映射在 `components/home/homeIcons.tsx`。替换美术时不需要改这里的逻辑。
 */
export function HomePage() {
  const navigate = useNavigate();
  const [pickerSlot, setPickerSlot] = useState<RoomSlot | null>(null);
  const [activePlaced, setActivePlaced] = useState<{ slot: RoomSlot; entry: PlacedEntry } | null>(null);
  const [momentFormOpen, setMomentFormOpen] = useState(false);
  const [sceneOverlay, setSceneOverlay] = useState<HomeInteractionId | null>(null);
  const [editingMoment, setEditingMoment] = useState<MomentEntry | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [decorating, setDecorating] = useState(false);
  const [questOpen, setQuestOpen] = useState(true);
  const [celebrate, setCelebrate] = useState(0);
  const [soundMenuOpen, setSoundMenuOpen] = useState(false);
  const [webglOk] = useState(hasWebGL);
  const [room3d, setRoom3d] = useState(() => {
    try {
      return window.localStorage.getItem(ROOM3D_PREF_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia(MOBILE_QUERY).matches,
  );
  const [stageScale, setStageScale] = useState(() =>
    typeof window === "undefined"
      ? 1
      : Math.min(window.innerWidth / CABIN_WIDTH, window.innerHeight / CABIN_HEIGHT),
  );
  const homeRef = useRef<HTMLDivElement>(null);
  const soundWrapRef = useRef<HTMLDivElement>(null);

  const roomItems = useRoomStore((s) => s.items);
  const roomLoading = useRoomStore((s) => s.loading);
  const roomLoaded = useRoomStore((s) => s.loaded);
  const roomError = useRoomStore((s) => s.error);
  const owned = useCollectionStore((s) => s.owned);
  const templates = useCollectionStore((s) => s.templates);
  const collectionLoaded = useCollectionStore((s) => s.loaded);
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
  const avatarUrl = useMemo(() => renderAvatar(avatarConfig, 168), [avatarConfig]);

  useEffect(() => {
    void useRoomStore.getState().load();
    void useCollectionStore.getState().load();
    void useTaskStore.getState().loadForDate(today).catch(() => undefined);
    void useMomentStore.getState().load({});
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
    void useUserStore.getState().loadStats().catch(() => undefined);
  }, [today]);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const handleChange = () => setIsMobile(mq.matches);
    handleChange();
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    if (isMobile) return;
    const el = homeRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageScale(Math.min(rect.width / CABIN_WIDTH, rect.height / CABIN_HEIGHT));
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isMobile]);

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

  const placedBySlot = useMemo(() => {
    const ownedMap = new Map(owned.map((o) => [o.id, o]));
    const templateMap = new Map(templates.map((t) => [t.id, t]));
    const map = new Map<string, PlacedEntry>();
    for (const item of roomItems) {
      const own = ownedMap.get(item.collectibleId);
      const template = own ? templateMap.get(own.templateId) : undefined;
      if (!template) continue;
      map.set(item.slotId, {
        slotId: item.slotId,
        templateId: template.id,
        name: template.name,
        imageUrl: template.imageUrl,
      });
    }
    return map;
  }, [roomItems, owned, templates]);

  /** 3D 房间用：slotId → 物品 */
  const placedFor3D = useMemo(() => {
    const map: Record<string, { imageUrl: string; name: string }> = {};
    for (const [slotId, entry] of placedBySlot) map[slotId] = { imageUrl: entry.imageUrl, name: entry.name };
    return map;
  }, [placedBySlot]);

  const show3d = room3d && webglOk;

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
  const roomReady = roomLoaded && collectionLoaded;
  const questRatio = todayTasks.length ? doneToday.length / todayTasks.length : 0;
  const questFilled = Math.min(QUEST_SEGMENTS, Math.round(questRatio * QUEST_SEGMENTS));
  const questExpanded = isMobile ? true : questOpen;
  const level = useMemo(() => levelFromStats(stats, ownedCount), [stats, ownedCount]);
  const month = Number(today.slice(5, 7));
  const day = Number(today.slice(8, 10));

  const handbook: HandbookItem[] = [
    {
      icon: "daily",
      label: "日常委托",
      to: "/daily",
      badge: pendingToday.length ? String(pendingToday.length) : undefined,
      active: true,
    },
    {
      icon: "projects",
      label: "长期项目",
      to: "/projects",
      badge: activeProjects.length ? String(activeProjects.length) : undefined,
    },
    {
      icon: "moments",
      label: "生活瞬间",
      to: "/moments",
      badge: String(moments.length),
    },
    {
      icon: "collection",
      label: "收藏图鉴",
      to: "/collection",
      badge: `${ownedCount}/${templatesTotal}`,
      wideBadge: true,
    },
    { icon: "friends", label: "好友拜访", to: "/friends" },
  ];

  const go = (path: string) => {
    sound.play("open");
    setSoundMenuOpen(false);
    navigate(path);
  };

  const handleHomeClick = () => {
    sound.play("click");
    setDecorating(false);
    setSoundMenuOpen(false);
    homeRef.current?.scrollTo({ top: 0, behavior: "smooth" });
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
        setCelebrate((n) => n + 1);
      }
      void useUserStore.getState().loadStats().catch(() => undefined);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleRemovePlaced = async () => {
    if (!activePlaced) return;
    setRemoving(true);
    try {
      const item = roomItems.find((i) => i.slotId === activePlaced.slot.id);
      if (item) await useRoomStore.getState().removeByCollectible(item.collectibleId);
      await useCollectionStore.getState().refreshOwned();
      sound.play("toggle");
      toast.success(`「${activePlaced.entry.name}」已收回图鉴`);
      setActivePlaced(null);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRemoving(false);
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
      // 设置没保存成功时恢复声音状态，避免界面与声音不一致
      if (next) ambient.stop();
      else ambient.start();
      toast.error(errorMessage(error));
    }
  };

  const handleToggleRoom3D = () => {
    sound.play("click");
    if (!webglOk) {
      toast.error("当前浏览器不支持 WebGL，3D 房间打不开");
      return;
    }
    setRoom3d((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(ROOM3D_PREF_KEY, next ? "1" : "0");
      } catch {
        /* 存不了就只在本次会话里生效 */
      }
      if (next) {
        setDecorating(false);
        setSoundMenuOpen(false);
      }
      return next;
    });
  };

  const handleRoom3DSlot = (slotId: string) => {
    const spot = getHomeSlotSpot(slotId);
    if (!spot) return;
    sound.play("click");
    const slot = toRoomSlot(spot);
    const entry = placedBySlot.get(slotId);
    if (entry) setActivePlaced({ slot, entry });
    else setPickerSlot(slot);
  };

  const handbookIconSize = isMobile ? 58 : 70;

  return (
    <>
      <div ref={homeRef} className={`cabin-home${isMobile ? " is-mobile" : ""}`}>
        <div className="cabin-backdrop" aria-hidden />

        <div
          className="cabin-stage"
          style={isMobile ? undefined : { transform: `translate(-50%, -50%) scale(${stageScale})` }}
        >
          <div className="cabin-scene">
            {show3d ? (
              <Suspense
                fallback={
                  <div className="cabin-scene-status">
                    <LoadingState label="正在布置 3D 房间…" />
                  </div>
                }
              >
                <Room3DStage
                  placed={placedFor3D}
                  showSlots={decorating}
                  showJoystick
                  hint="WASD / 方向键走动 · 拖拽转视角 · 点家具或展示位会自动走过去"
                  onFurniture={(name) => {
                    const to = FURNITURE_ROUTES[name];
                    if (to) go(to);
                  }}
                  onSlot={handleRoom3DSlot}
                />
              </Suspense>
            ) : (
              <img src="/ui/home/bg.webp" alt="" aria-hidden className="cabin-bg" draggable={false} />
            )}

            {!roomReady && !roomError && (
              <div className="cabin-scene-status">
                <LoadingState label={roomLoading ? "正在打开房门…" : "正在整理房间…"} />
              </div>
            )}
            {roomError && !roomReady && (
              <div className="cabin-scene-status">
                <ErrorState
                  message={roomError}
                  onRetry={() => {
                    void useRoomStore.getState().load();
                    void useCollectionStore.getState().load();
                  }}
                />
              </div>
            )}

            {roomReady &&
              !show3d &&
              HOME_SLOT_SPOTS.map((spot) => {
                const entry = placedBySlot.get(spot.id);
                if (!entry && !decorating) return null;
                const style = { left: `${spot.x}%`, top: `${spot.y}%`, width: `${spot.size}%` };
                const slot = toRoomSlot(spot);

                if (!entry) {
                  return (
                    <motion.button
                      key={spot.id}
                      type="button"
                      className="cabin-slot is-empty"
                      style={style}
                      whileTap={{ scale: 0.92 }}
                      onClick={() => {
                        sound.play("click");
                        setPickerSlot(slot);
                      }}
                      aria-label={`${spot.label}，空展示位，点击选择收藏品摆放`}
                    >
                      <Plus size={22} strokeWidth={2.8} aria-hidden />
                      <span className="cabin-slot-label">{spot.label}</span>
                    </motion.button>
                  );
                }

                return (
                  <motion.button
                    key={spot.id}
                    type="button"
                    className={`cabin-slot is-placed${decorating ? " is-editing" : ""}`}
                    style={style}
                    whileTap={{ scale: 0.92 }}
                    whileHover={{ scale: 1.08 }}
                    onClick={() => {
                      sound.play("click");
                      setActivePlaced({ slot, entry });
                    }}
                    aria-label={`${spot.label}上摆放着「${entry.name}」，点击查看`}
                  >
                    <motion.img
                      key={entry.templateId}
                      src={entry.imageUrl}
                      alt={entry.name}
                      className="cabin-slot-item"
                      initial={{ scale: 0.4, opacity: 0, y: -40 }}
                      animate={{ scale: 1, opacity: 1, y: 0 }}
                      transition={{ type: "spring", stiffness: 320, damping: 15 }}
                      draggable={false}
                    />
                    {decorating && <span className="cabin-slot-label">{spot.label}</span>}
                  </motion.button>
                );
              })}

            {roomReady && !show3d && !decorating &&
              HOME_INTERACTION_SPOTS.map((spot) => {
                const Icon = HOTSPOT_ICONS[spot.id];
                const style = { left: `${spot.x}%`, top: `${spot.y}%`, width: `${spot.size}%` };
                return (
                  <motion.button
                    key={spot.id}
                    type="button"
                    className="cabin-hotspot"
                    style={style}
                    whileTap={{ scale: 0.9 }}
                    whileHover={{ scale: 1.07 }}
                    onClick={() => {
                      sound.play("open");
                      setSceneOverlay(spot.id);
                    }}
                    aria-label={`${spot.label}：${spot.hint}`}
                    title={spot.hint}
                  >
                    <span className="cabin-hotspot-badge">
                      <Icon size={40} strokeWidth={2.1} aria-hidden />
                    </span>
                    <span className="cabin-hotspot-label">{spot.label}</span>
                  </motion.button>
                );
              })}

            <AnimatePresence>
              {celebrate > 0 && (
                <motion.div
                  key={`burst-${celebrate}`}
                  className="game-burst"
                  style={{ left: "50%", top: "46%" }}
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  aria-hidden
                >
                  {BURST_ANGLES.map((angle, index) => {
                    const rad = (angle * Math.PI) / 180;
                    const distance = 100 + (index % 3) * 30;
                    return (
                      <motion.span
                        key={angle}
                        className="game-burst-dot"
                        initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
                        animate={{
                          x: Math.cos(rad) * distance,
                          y: Math.sin(rad) * distance,
                          scale: [0.4, 1.3, 0.8],
                          opacity: [1, 1, 0],
                        }}
                        transition={{ duration: 0.85, ease: "easeOut" }}
                      />
                    );
                  })}
                  <motion.span
                    className="game-burst-plus"
                    initial={{ y: 0, opacity: 0, scale: 0.6 }}
                    animate={{ y: -110, opacity: [0, 1, 1, 0], scale: 1 }}
                    transition={{ duration: 1.15, ease: "easeOut" }}
                  >
                    +1 ✦
                  </motion.span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 左上：屋主名片 */}
          <div className="cabin-player">
            <button
              type="button"
              className="cabin-player-avatar"
              onClick={() => {
                sound.play("open");
                navigate("/dressup");
              }}
              aria-label="打理我的形象（换装）"
              title="换装 / 打理形象"
            >
              <span className="cabin-avatar-ring">
                {profile?.avatarFileId ? (
                  <FileImage fileId={profile.avatarFileId} alt="" className="cabin-avatar-img" />
                ) : (
                  <img src={avatarUrl} alt="" className="cabin-avatar-img" draggable={false} />
                )}
              </span>
            </button>
            <button
              type="button"
              className="cabin-player-info"
              onClick={() => go("/profile")}
              aria-label="打开个人档案"
            >
              <span className="cabin-player-text">
                <span className="cabin-player-line">
                  <strong className="cabin-player-name">{profile?.nickname || "小屋主人"}</strong>
                  <span className="cabin-player-level">Lv.{level}</span>
                </span>
                <span className="cabin-player-sub">
                  {greeting()} · {month}月{day}日
                </span>
              </span>
              <img src="/ui/home/arrow.svg" alt="" aria-hidden className="cabin-player-arrow" />
            </button>
          </div>

          {/* 右上：小屋手册 */}
          <nav className="cabin-handbook" aria-label="小屋手册">
            {handbook.map((item) => (
              <button
                key={item.to}
                type="button"
                className={`cabin-hb-item${item.active ? " is-active" : ""}`}
                onClick={() => go(item.to)}
              >
                <span className="cabin-hb-icon">
                  <HomeIcon name={item.icon} size={handbookIconSize} />
                </span>
                <span className="cabin-hb-label">{item.label}</span>
                {item.badge !== undefined && (
                  <span className={`cabin-hb-badge${item.wideBadge ? " is-wide" : ""}${item.active ? " is-alert" : ""}`}>
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* 左侧：今日委托 */}
          <aside className={`cabin-quest${questExpanded ? "" : " is-collapsed"}`} aria-label="今日委托">
            <div className="cabin-quest-banner">
              <div className="cabin-quest-banner-inner">
                <span className="cabin-quest-title">今日委托</span>
                <span className="cabin-quest-count">
                  {doneToday.length} / {todayTasks.length}
                </span>
              </div>
            </div>
            <button
              type="button"
              className="cabin-quest-collapse"
              onClick={() => setQuestOpen((v) => !v)}
              aria-label={questExpanded ? "收起今日委托" : "展开今日委托"}
              aria-expanded={questExpanded}
            >
              <img
                src="/ui/home/chevron.svg"
                alt=""
                aria-hidden
                className="cabin-chevron"
                style={{ transform: questExpanded ? "rotate(-90deg)" : "rotate(0deg)" }}
              />
            </button>

            <div className="cabin-quest-body">
              <div className="cabin-quest-segments" aria-hidden>
                {Array.from({ length: QUEST_SEGMENTS }, (_, index) => (
                  <span key={index} className={index < questFilled ? "is-done" : undefined} />
                ))}
              </div>

              {!tasksLoaded && <p className="cabin-quest-empty">正在整理今天的委托…</p>}
              {tasksLoaded && todayTasks.length === 0 && (
                <div className="cabin-quest-empty">
                  <p>今天还没有委托</p>
                  <button type="button" className="cabin-quest-empty-btn" onClick={() => go("/daily")}>
                    <Plus size={15} aria-hidden />
                    去安排一件小事
                  </button>
                </div>
              )}
              {tasksLoaded && todayTasks.length > 0 && (
                <ul className="cabin-quest-list">
                  {questTasks.map((task) => {
                    const done = task.status === "completed";
                    const busy = busyTaskId === task.id;
                    return (
                      <li key={task.id}>
                        <div className={`cabin-quest-item${done ? " is-done" : ""}`}>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.82 }}
                            disabled={busy}
                            onClick={() => void handleToggleTask(task)}
                            aria-pressed={done}
                            aria-label={done ? `撤销完成：${task.title}` : `完成任务：${task.title}`}
                            className={`cabin-quest-check${done ? " is-done" : ""}`}
                          >
                            {busy ? (
                              <LoaderCircle size={16} className="animate-spin" aria-hidden />
                            ) : done ? (
                              <img src="/ui/home/check.svg" alt="" aria-hidden className="cabin-check-icon" />
                            ) : null}
                          </motion.button>
                          <span className="cabin-quest-item-title" title={task.title}>
                            {task.title}
                          </span>
                          <span className="cabin-quest-chip" data-cat={task.category}>
                            {questChipLabel(task)}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <footer className="cabin-quest-foot">
              <button type="button" className="cabin-quest-all" onClick={() => go("/daily")}>
                全部委托
                <img src="/ui/home/arrow.svg" alt="" aria-hidden className="cabin-arrow-icon" />
              </button>
            </footer>
          </aside>

          {/* 左下：位置与系统操作 */}
          <div className="cabin-tools">
            <button
              type="button"
              className="cabin-tool-home"
              onClick={handleHomeClick}
              aria-current="page"
              title="回到我的小屋"
            >
              <img src="/ui/home/home.svg" alt="" aria-hidden className="cabin-tool-home-icon" />
              <span>我的小屋</span>
            </button>

            <div className="cabin-sound-wrap" ref={soundWrapRef}>
              <button
                type="button"
                className={`cabin-tool-round${!ambientEnabled && !soundEnabled ? " is-off" : ""}`}
                onClick={() => {
                  sound.play("click");
                  setSoundMenuOpen((v) => !v);
                }}
                aria-label="声音设置"
                aria-expanded={soundMenuOpen}
                title="声音设置"
              >
                <img src="/ui/home/sound.svg" alt="" aria-hidden className="cabin-tool-round-icon" />
              </button>
              {soundMenuOpen && (
                <div className="cabin-sound-pop" role="dialog" aria-label="声音设置">
                  <button
                    type="button"
                    className="cabin-sound-row"
                    role="switch"
                    aria-checked={ambientEnabled}
                    onClick={() => void handleToggleAmbient()}
                  >
                    <span className="cabin-sound-row-text">
                      <strong>白噪音</strong>
                      <small>鸟鸣 · 虫鸣 · 风过林梢</small>
                    </span>
                    <span className={`cabin-switch${ambientEnabled ? " is-on" : ""}`} aria-hidden>
                      <span />
                    </span>
                  </button>
                  <button
                    type="button"
                    className="cabin-sound-row"
                    role="switch"
                    aria-checked={soundEnabled}
                    onClick={() => void handleToggleSound()}
                  >
                    <span className="cabin-sound-row-text">
                      <strong>操作音效</strong>
                      <small>点击与完成提示音</small>
                    </span>
                    <span className={`cabin-switch${soundEnabled ? " is-on" : ""}`} aria-hidden>
                      <span />
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="cabin-tool-round"
              onClick={() => go("/settings")}
              aria-label="设置与备份"
              title="设置与备份"
            >
              <img src="/ui/home/settings.svg" alt="" aria-hidden className="cabin-tool-round-icon" />
            </button>

            <button
              type="button"
              className="cabin-tool-round cabin-tool-study"
              onClick={() => go("/study")}
              aria-label="线上自习室"
              title="线上自习室"
            >
              <BookOpen size={26} strokeWidth={2.2} aria-hidden />
            </button>

            <button
              type="button"
              className={`cabin-tool-round${show3d ? " is-active" : ""}`}
              onClick={handleToggleRoom3D}
              aria-pressed={show3d}
              aria-label={show3d ? "切回 2D 房间" : "打开 3D 房间"}
              title={show3d ? "切回 2D 房间" : "打开 3D 房间（可以走进去）"}
            >
              <Box size={26} strokeWidth={2.2} aria-hidden />
            </button>
          </div>

          {/* 右下：房间与拍照 */}
          <div className="cabin-actions">
            <motion.button
              type="button"
              className={`cabin-action is-decorate${decorating ? " is-active" : ""}`}
              whileTap={{ scale: 0.95 }}
              aria-pressed={decorating}
              onClick={() => {
                sound.play("click");
                setDecorating((v) => {
                  const next = !v;
                  if (next) {
                    setQuestOpen(false);
                    setSoundMenuOpen(false);
                  }
                  return next;
                });
              }}
            >
              <span className="cabin-action-circle">
                <span className="cabin-action-inner">
                  <HomeIcon name="decorate" size={isMobile ? 52 : 74} />
                </span>
              </span>
              <span className="cabin-action-label">{decorating ? "完成布置" : "布置房间"}</span>
            </motion.button>
            <motion.button
              type="button"
              className="cabin-action is-record"
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                sound.play("click");
                setMomentFormOpen(true);
              }}
            >
              <span className="cabin-action-circle">
                <span className="cabin-action-inner">
                  <HomeIcon name="record" size={isMobile ? 66 : 94} />
                </span>
              </span>
              <span className="cabin-action-label">记录此刻</span>
            </motion.button>
          </div>

          {decorating && (
            <p className="cabin-decor-hint">
              {show3d
                ? "点击房间里的发光圆环摆放收藏品 · 再点一次「完成布置」退出"
                : "点击发光的虚线框摆放收藏品 · 再点一次「完成布置」退出"}
            </p>
          )}
        </div>
      </div>

      {/* 空展示位 → 选择收藏品 */}
      <SlotPickerModal open={Boolean(pickerSlot)} slot={pickerSlot} onClose={() => setPickerSlot(null)} />

      {/* 已摆放收藏品 → 操作 */}
      <Modal
        open={Boolean(activePlaced)}
        onClose={() => setActivePlaced(null)}
        title={activePlaced ? `${activePlaced.slot.label}上的收藏品` : ""}
        subtitle={activePlaced ? `「${activePlaced.entry.name}」正摆在这里` : undefined}
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" disabled={removing} onClick={() => setActivePlaced(null)}>
              关闭
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (!activePlaced) return;
                const templateId = activePlaced.entry.templateId;
                setActivePlaced(null);
                navigate(`/collection/${templateId}`);
              }}
            >
              查看收藏品
            </Button>
          </>
        }
      >
        {activePlaced && (
          <div className="flex flex-col items-center gap-3 pb-1">
            <img
              src={activePlaced.entry.imageUrl}
              alt={activePlaced.entry.name}
              className="h-32 w-32 rounded-[28px] object-contain drop-shadow-[0_8px_12px_rgba(101,87,77,0.22)]"
              draggable={false}
            />
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => setActivePlaced(null)}>
                继续布置
              </Button>
              <Button variant="danger-ghost" size="sm" disabled={removing} onClick={() => void handleRemovePlaced()}>
                {removing && <LoaderCircle size={14} className="animate-spin" aria-hidden />}
                收回图鉴
              </Button>
            </div>
            <p className="text-[11.5px] text-ink-faint">收回不会丢失收藏品，可以随时从图鉴重新摆放</p>
          </div>
        )}
      </Modal>

      <MomentFormModal
        open={momentFormOpen}
        entry={editingMoment}
        onClose={() => {
          setMomentFormOpen(false);
          setEditingMoment(null);
        }}
        onSaved={() => {
          void useMomentStore.getState().refresh();
        }}
      />

      {/* 场景交互浮层：笔记本 / 照片墙 / 团子的日志 */}
      <NotebookOverlay open={sceneOverlay === "notebook"} onClose={() => setSceneOverlay(null)} />
      <PhotoWallOverlay open={sceneOverlay === "photoWall"} onClose={() => setSceneOverlay(null)} />
      <JournalOverlay open={sceneOverlay === "journal"} onClose={() => setSceneOverlay(null)} />
    </>
  );
}
