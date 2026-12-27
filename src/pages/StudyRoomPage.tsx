import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Sparkles } from "lucide-react";
import { renderAvatar } from "../assets/avatarArt";
import { createId } from "../domain/id";
import { todayKey } from "../domain/date";
import { focusService } from "../services/focusService";
import { sound } from "../services/soundService";
import {
  ambient,
  AMBIENT_SCENES,
  DEFAULT_AMBIENT_SCENE,
  type AmbientScene,
} from "../services/ambientService";
import {
  BOT_TICK_MS,
  CHEER_EMOJIS,
  FREE_TARGET,
  PEER_HEARTBEAT_MS,
  PEER_TIMEOUT_MS,
  STUDY_CHANNEL_NAME,
  STUDY_ROOMS,
  initialBotFocus,
  pickCheerLine,
  simulateBotTick,
  type CheerEvent,
  type Participant,
  type ParticipantState,
  type StudyMessage,
  type StudyRoomDef,
  type StudyTarget,
} from "../services/studyRoomService";
import { useAvatarStore } from "../stores/useAvatarStore";
import { useUserStore } from "../stores/useUserStore";
import { confirmAction, toast } from "../stores/useUIStore";
import { cx } from "../utils/cx";
import { GamePage } from "../components/layout/GamePage";
import { StudyTargetPicker } from "../components/study/StudyTargetPicker";

interface PeerInfo {
  id: string;
  name: string;
  emoji: string;
  color: string;
  room: string;
  focusMinutes: number;
  state: ParticipantState;
  lastSeen: number;
}

const STATE_LABELS: Record<ParticipantState, string> = {
  focusing: "专注中",
  resting: "小憩中",
  idle: "发呆中",
};

const ROOM_VISUALS: Record<string, { image: string; bg: string; tags: string[]; friendOn?: boolean; focus: number }> = {
  night: {
    image: "/ui/study-night.webp",
    bg: "#e0e8fb",
    tags: ["静音自习", "窗外细雨"],
    friendOn: true,
    focus: 82,
  },
  morning: {
    image: "/ui/study-morning.webp",
    bg: "#ffe6cd",
    tags: ["晨读", "林间鸟鸣"],
    friendOn: true,
    focus: 64,
  },
  library: {
    image: "/ui/study-library.webp",
    bg: "#e0eeda",
    tags: ["深度专注", "书桌写字"],
    focus: 91,
  },
};

/** 「好友在学」角标与筛选共用同一判断：房间标记了 friendOn 且房里确实有伙伴。 */
function friendStudyingName(room: StudyRoomDef): string | null {
  if (!ROOM_VISUALS[room.id]?.friendOn) return null;
  return room.bots[0]?.name ?? null;
}

const FOCUS_MIN = 1;
const FOCUS_MAX = 180;
const BREAK_MIN = 1;
const BREAK_MAX = 60;
const CHEER_FLOAT_MS = 3200;
const CHEER_FEED_LIMIT = 30;
const AI_CHEER_NAME = "小魔女";

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 专注时长的口语化显示（<1 分钟显示秒数） */
function formatFocusSpan(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe < 60) return `${safe} 秒`;
  return `${Math.round(safe / 60)} 分钟`;
}

function roomCodeOf(room: StudyRoomDef): string {
  if (room.id === "night") return "0826";
  if (room.id === "morning") return "1024";
  if (room.id === "library") return "3077";
  return room.id.slice(-4).toUpperCase();
}

/** 本轮目标卡片的展示文案 */
function targetMeta(target: StudyTarget): { tag: string; sub: string } {
  switch (target.kind) {
    case "free":
      return { tag: "本轮目标", sub: "不绑定任务，安静地专注一会儿。" };
    case "task":
      return { tag: "今日任务", sub: "来自今日任务，完成后照常结算奖励。" };
    case "project":
      return { tag: "长期目标", sub: "整个长期目标，这一轮为它推进一点。" };
    default:
      return { tag: "长期目标 · 小目标", sub: `来自长期目标「${target.parentTitle ?? "长期目标"}」` };
  }
}

/** AI 伙伴在不同计时阶段的鼓励语 */
function pickAiLine(state: { running: boolean; mode: "focus" | "rest"; remaining: number }): string {
  if (state.mode === "rest") return "休息的时候不用有负罪感，喝口水，伸个懒腰吧。";
  if (!state.running) return "准备好了就点「开始」吧，我先帮你把书翻开。";
  if (state.remaining <= 60) return "就快好了，再坚持最后一下下。";
  return pickCheerLine();
}

interface MinuteStepperProps {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  label: string;
}

/** 可自由输入或加减的分钟步进器（1–180 分钟，不限死档位） */
function MinuteStepper({ value, onChange, min, max, step = 5, disabled, label }: MinuteStepperProps) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText(String(value));
  }, [value]);

  const commit = (rawText?: string) => {
    const raw = (rawText ?? text).trim();
    const n = Number(raw);
    if (!raw || !Number.isFinite(n)) {
      setText(String(value));
      return;
    }
    const next = Math.min(max, Math.max(min, Math.round(n)));
    setText(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <span className="st-stepper" role="group" aria-label={label}>
      <button
        type="button"
        className="st-stepper-btn"
        aria-label={`${label}减少 ${step} 分钟`}
        disabled={disabled || value <= min}
        onClick={() => onChange(Math.max(min, value - step))}
      >
        −
      </button>
      <span className="st-stepper-value">
        <input
          className="st-stepper-input"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={text}
          disabled={disabled}
          aria-label={`${label}（分钟）`}
          onChange={(event) => setText(event.target.value)}
          onBlur={(event) => commit(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit(event.currentTarget.value);
              event.currentTarget.blur();
            } else if (event.key === "Escape") {
              setText(String(value));
              event.currentTarget.blur();
            }
          }}
        />
        <span className="st-stepper-unit">分钟</span>
      </span>
      <button
        type="button"
        className="st-stepper-btn"
        aria-label={`${label}增加 ${step} 分钟`}
        disabled={disabled || value >= max}
        onClick={() => onChange(Math.min(max, value + step))}
      >
        ＋
      </button>
    </span>
  );
}

interface SceneChipsProps {
  value: AmbientScene;
  onChange: (scene: AmbientScene) => void;
}

/** 白噪音场景选择（CC0 真实录音：细雨 / 鸟鸣 / 写字 / 炉火 / 溪水） */
function SceneChips({ value, onChange }: SceneChipsProps) {
  return (
    <div className="st-scene-chips" role="radiogroup" aria-label="白噪音场景">
      {AMBIENT_SCENES.map((scene) => (
        <button
          key={scene.id}
          type="button"
          role="radio"
          aria-checked={value === scene.id}
          className={cx("st-scene-chip", value === scene.id && "is-active")}
          onClick={() => onChange(scene.id)}
        >
          <span className="st-scene-emoji" aria-hidden>
            {scene.emoji}
          </span>
          <span className="st-scene-text">
            <strong>{scene.label}</strong>
            <small>{scene.hint}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

interface VolumeRowProps {
  value: number;
  onChange: (value: number) => void;
}

/** 白噪音音量滑杆（0–100） */
function VolumeRow({ value, onChange }: VolumeRowProps) {
  return (
    <label className="st-volume">
      <span className="st-volume-icon" aria-hidden>
        ♫
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        aria-label="白噪音音量"
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output className="st-volume-value">{value === 0 ? "静音" : `${value}%`}</output>
    </label>
  );
}

/** 线上自习室：大厅（目标任务 / 时长 / 白噪音 / 伙伴）+ 房间（计时 / 同窗 / 加油墙）。 */
export function StudyRoomPage() {
  const profile = useUserStore((s) => s.profile);
  const ambientEnabled = useUserStore((s) => s.ambientEnabled);
  const avatarConfig = useAvatarStore((s) => s.config);
  const avatarUrl = useMemo(() => renderAvatar(avatarConfig, 56), [avatarConfig]);

  const selfIdRef = useRef(createId("peer"));
  const selfSecondsRef = useRef(0);
  const selfRunningRef = useRef(false);
  const roomRef = useRef<StudyRoomDef | null>(null);
  const targetRef = useRef<StudyTarget>(FREE_TARGET);
  const timerModeRef = useRef<"focus" | "rest">("focus");
  const durationRef = useRef(25 * 60);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const ambientEnabledRef = useRef(ambientEnabled);
  const dndRef = useRef(false);
  const completionGuardRef = useRef(false);
  const actionLockRef = useRef(0);

  const [customRooms, setCustomRooms] = useState<StudyRoomDef[]>([]);
  const [room, setRoom] = useState<StudyRoomDef | null>(null);
  const [peers, setPeers] = useState<Record<string, PeerInfo>>({});
  const [bots, setBots] = useState<(Participant & { restTicksLeft: number })[]>([]);
  const [cheers, setCheers] = useState<CheerEvent[]>([]);
  const [cheerFeed, setCheerFeed] = useState<CheerEvent[]>([]);
  const [selfSeconds, setSelfSeconds] = useState(0);
  const [selfRunning, setSelfRunning] = useState(false);
  const [timerMode, setTimerMode] = useState<"focus" | "rest">("focus");
  const [todayStats, setTodayStats] = useState<{ rounds: number; minutes: number }>({ rounds: 0, minutes: 0 });

  // 大厅设置
  const [companion, setCompanion] = useState<"ai" | "friends">("ai");
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [target, setTarget] = useState<StudyTarget>(FREE_TARGET);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [ambientScene, setAmbientScene] = useState<AmbientScene>(() => ambient.getScene());
  const [volume, setVolume] = useState(() => Math.round(ambient.getVolume() * 100));
  const [previewOn, setPreviewOn] = useState(false);
  const [remindOn, setRemindOn] = useState(true);
  const [dnd, setDnd] = useState(false);
  const [roomFilter, setRoomFilter] = useState<"all" | "friends">("all");
  const [roomCode, setRoomCode] = useState("");

  const selfName = profile?.nickname?.trim() || "小屋主人";
  const rooms = useMemo(() => [...STUDY_ROOMS, ...customRooms], [customRooms]);
  const duration = (timerMode === "focus" ? focusMinutes : breakMinutes) * 60;
  const completed = selfSeconds >= duration;

  useEffect(() => {
    selfSecondsRef.current = selfSeconds;
  }, [selfSeconds]);
  useEffect(() => {
    selfRunningRef.current = selfRunning;
  }, [selfRunning]);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);
  useEffect(() => {
    targetRef.current = target;
  }, [target]);
  useEffect(() => {
    timerModeRef.current = timerMode;
    durationRef.current = duration;
  }, [timerMode, duration]);
  useEffect(() => {
    ambientEnabledRef.current = ambientEnabled;
  }, [ambientEnabled]);
  useEffect(() => {
    dndRef.current = dnd;
  }, [dnd]);

  /* ---------------------------- 白噪音（真实播放） ---------------------------- */

  // 回到大厅 / 页面卸载时：恢复 App 全局环境音偏好
  const restoreAppAmbient = useCallback(() => {
    if (ambientEnabledRef.current) {
      ambient.setScene(DEFAULT_AMBIENT_SCENE);
      ambient.setVolume(1);
      ambient.start();
    } else {
      ambient.stop();
    }
  }, []);

  useEffect(() => {
    if (room || previewOn) return;
    restoreAppAmbient();
  }, [room, previewOn, restoreAppAmbient]);

  useEffect(() => {
    if (room || previewOn) {
      ambient.setScene(ambientScene);
      ambient.setVolume(volume / 100);
      ambient.start();
    }
  }, [room, previewOn, ambientScene, volume]);

  useEffect(() => () => restoreAppAmbient(), [restoreAppAmbient]);

  const togglePreview = () => {
    if (previewOn) {
      setPreviewOn(false);
      restoreAppAmbient();
      return;
    }
    sound.play("click");
    setPreviewOn(true);
    // 在用户点击的同一个手势里启动，避免自动播放策略拦截
    ambient.setScene(ambientScene);
    ambient.setVolume(volume / 100);
    ambient.start();
  };

  const handleSceneChange = (next: AmbientScene) => {
    setAmbientScene(next);
    sound.play("click");
    if (room || previewOn) {
      ambient.setScene(next);
      ambient.setVolume(volume / 100);
      ambient.start();
    }
  };

  const handleVolumeChange = (next: number) => {
    setVolume(next);
    if (room || previewOn) {
      ambient.setVolume(next / 100);
      ambient.start();
    }
  };

  /* -------------------------------- 计时与记录 -------------------------------- */

  // 自己的专注计时器
  useEffect(() => {
    if (!selfRunning) return;
    const timer = window.setInterval(() => setSelfSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [selfRunning]);

  // 读取今日专注统计
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const stats = await focusService.getTodayStats(todayKey());
        if (!cancelled) setTodayStats(stats);
      } catch {
        // 加载失败时保持默认值，不影响计时
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const pushCheer = useCallback((event: CheerEvent, float = true) => {
    setCheerFeed((prev) => [event, ...prev].slice(0, CHEER_FEED_LIMIT));
    if (!float) return;
    setCheers((prev) => [...prev.slice(-4), event]);
    window.setTimeout(() => {
      setCheers((prev) => prev.filter((c) => c.id !== event.id));
    }, CHEER_FLOAT_MS);
  }, []);

  // 倒计时走完：记录专注会话 / 提示休息
  useEffect(() => {
    if (selfSeconds < duration) return;
    if (completionGuardRef.current) return;
    completionGuardRef.current = true;
    setSelfRunning(false);
    if (timerMode === "focus") {
      const chosen = targetRef.current;
      const endedAt = new Date();
      const startedAt = new Date(endedAt.getTime() - duration * 1000);
      const taskId = chosen.kind === "task" ? chosen.id : undefined;
      const nodeId = chosen.kind === "node" ? chosen.id : undefined;
      const projectId = chosen.kind === "project" ? chosen.id : chosen.kind === "node" ? chosen.projectId : undefined;
      const targetTitle = chosen.kind === "free" ? undefined : chosen.title;
      void focusService
        .recordCompletedFocus({
          taskId,
          projectId,
          nodeId,
          targetTitle,
          startedAt: startedAt.toISOString(),
          endedAt: endedAt.toISOString(),
          durationMs: duration * 1000,
        })
        .then(() => focusService.getTodayStats(todayKey()))
        .then((stats) => setTodayStats(stats))
        .catch(() => {});
      toast.success(
        chosen.kind === "free" ? "魔药熬好了！休息一下吧" : `魔药熬好了！「${chosen.title}」这轮专注已记下`,
      );
      if (companion === "ai" && !dndRef.current) {
        pushCheer({
          id: createId("cheer"),
          name: AI_CHEER_NAME,
          emoji: "🎉",
          role: "ai",
          text: "这一轮熬好了！站起来走两步，喝口水吧。",
        });
      } else if (companion === "ai") {
        pushCheer(
          {
            id: createId("cheer"),
            name: AI_CHEER_NAME,
            emoji: "🎉",
            role: "ai",
            text: "这一轮熬好了！站起来走两步，喝口水吧。",
          },
          false,
        );
      }
      if (remindOn) sound.play("complete");
    } else {
      toast.info("休息结束，继续加油");
      if (remindOn) sound.play("open");
    }
  }, [selfSeconds, duration, timerMode, remindOn, companion, pushCheer]);

  /* ---------------------- 进入房间：联机 / bots / 鼓励 ---------------------- */

  useEffect(() => {
    if (!room) {
      setBots([]);
      return;
    }
    setCheerFeed([]);
    setCheers([]);

    const initial = room.bots.map((b, i) => ({
      id: `bot_${room.id}_${i}`,
      name: b.name,
      emoji: b.emoji,
      color: b.color,
      isSelf: false,
      isBot: true,
      focusMinutes: initialBotFocus(i),
      state: "focusing" as ParticipantState,
      restTicksLeft: 0,
    }));
    setBots(initial);

    const timers: number[] = [];

    // bots 节拍：推进状态，并定时给同窗送带鼓励语的应援
    const botTimer = window.setInterval(() => {
      setBots((prev) => prev.map((b) => simulateBotTick(b, Math.random())));
      const def = room.bots.length > 0 ? room.bots[Math.floor(Math.random() * room.bots.length)] : undefined;
      if (def && Math.random() < 0.65) {
        const emoji = CHEER_EMOJIS[Math.floor(Math.random() * CHEER_EMOJIS.length)] ?? "👏";
        pushCheer(
          { id: createId("cheer"), name: def.name, emoji, role: "friend", text: pickCheerLine() },
          !dndRef.current,
        );
      }
    }, BOT_TICK_MS);

    // 进房欢迎（选一位同窗）
    const welcomeBot = room.bots.length > 0 ? room.bots[Math.floor(Math.random() * room.bots.length)] : undefined;
    if (welcomeBot) {
      timers.push(
        window.setTimeout(() => {
          pushCheer(
            {
              id: createId("cheer"),
              name: welcomeBot.name,
              emoji: "👋",
              role: "friend",
              text: "欢迎回来，一起安静学一会儿吧。",
            },
            !dndRef.current,
          );
        }, 1400),
      );
    }

    // AI 伙伴：进房问候 + 定时鼓励（每一轮开始/结束也会单独鼓励）
    if (companion === "ai") {
      timers.push(
        window.setTimeout(() => {
          pushCheer(
            {
              id: createId("cheer"),
              name: AI_CHEER_NAME,
              emoji: "✨",
              role: "ai",
              text: `欢迎回来，${selfName}。今天也一起慢慢往前走吧。`,
            },
            !dndRef.current,
          );
        }, 800),
      );
      const cheerLoop = () => {
        const delay = 32_000 + Math.random() * 18_000;
        const id = window.setTimeout(() => {
          pushCheer(
            {
              id: createId("cheer"),
              name: AI_CHEER_NAME,
              emoji: "✨",
              role: "ai",
              text: pickAiLine({
                running: selfRunningRef.current,
                mode: timerModeRef.current,
                remaining: Math.max(0, durationRef.current - selfSecondsRef.current),
              }),
            },
            !dndRef.current,
          );
          cheerLoop();
        }, delay);
        timers.push(id);
      };
      timers.push(window.setTimeout(cheerLoop, 12_000));
    }

    let channel: BroadcastChannel | null = null;
    let heartbeat = 0;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(STUDY_CHANNEL_NAME);
      channelRef.current = channel;
      const post = (msg: StudyMessage) => {
        try {
          channel?.postMessage(msg);
        } catch {
          /* 通道已关闭则忽略 */
        }
      };

      channel.onmessage = (event: MessageEvent<StudyMessage>) => {
        const msg = event.data;
        if (!msg || typeof msg !== "object") return;
        if (msg.type === "hello") {
          const p = msg.peer;
          setPeers((prev) => ({
            ...prev,
            [p.id]: { ...p, lastSeen: Date.now() },
          }));
          const currentRoom = roomRef.current;
          if (currentRoom && p.room === currentRoom.id) {
            post({
              type: "state",
              peer: {
                id: selfIdRef.current,
                room: currentRoom.id,
                focusMinutes: Math.floor(selfSecondsRef.current / 60),
                state: selfRunningRef.current ? "focusing" : "idle",
              },
            });
          }
        } else if (msg.type === "state") {
          const p = msg.peer;
          setPeers((prev) =>
            prev[p.id]
              ? {
                  ...prev,
                  [p.id]: {
                    ...prev[p.id],
                    room: p.room,
                    focusMinutes: p.focusMinutes,
                    state: p.state,
                    lastSeen: Date.now(),
                  },
                }
              : prev,
          );
        } else if (msg.type === "bye") {
          setPeers((prev) => {
            const next = { ...prev };
            delete next[msg.peer.id];
            return next;
          });
        } else if (msg.type === "cheer") {
          pushCheer(
            {
              id: createId("cheer"),
              name: msg.peer.name,
              emoji: msg.peer.emoji,
              text: msg.peer.text,
              role: "friend",
            },
            !dndRef.current,
          );
        }
      };

      post({
        type: "hello",
        peer: {
          id: selfIdRef.current,
          name: selfName,
          emoji: "🪴",
          color: "#A8B99D",
          room: room.id,
          focusMinutes: 0,
          state: "idle",
        },
      });

      heartbeat = window.setInterval(() => {
        const currentRoom = roomRef.current;
        if (!currentRoom) return;
        post({
          type: "state",
          peer: {
            id: selfIdRef.current,
            room: currentRoom.id,
            focusMinutes: Math.floor(selfSecondsRef.current / 60),
            state: selfRunningRef.current ? "focusing" : "idle",
          },
        });
        setPeers((prev) => {
          const now = Date.now();
          const next: Record<string, PeerInfo> = {};
          let changed = false;
          for (const [id, p] of Object.entries(prev)) {
            if (now - p.lastSeen > PEER_TIMEOUT_MS) changed = true;
            else next[id] = p;
          }
          return changed ? next : prev;
        });
      }, PEER_HEARTBEAT_MS);
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.clearInterval(botTimer);
      if (heartbeat) window.clearInterval(heartbeat);
      if (channel) {
        try {
          channel.postMessage({ type: "bye", peer: { id: selfIdRef.current } } satisfies StudyMessage);
        } catch {
          /* 通道已关闭则忽略 */
        }
        channel.close();
        channelRef.current = null;
      }
    };
  }, [room, pushCheer, selfName, companion]);

  /* -------------------------------- 房间操作 -------------------------------- */

  const pushStartCheer = () => {
    if (companion !== "ai") return;
    window.setTimeout(() => {
      pushCheer(
        {
          id: createId("cheer"),
          name: AI_CHEER_NAME,
          emoji: "✨",
          role: "ai",
          text: timerModeRef.current === "rest" ? "好好歇一会儿，我帮你看着时间。" : "开始啦，我就在旁边陪着你。",
        },
        !dndRef.current,
      );
    }, 450);
  };

  /** 防连点：400ms 内的第二次点击直接忽略（暂停/继续、重置、切换模式、退出房间共用） */
  const acquireActionLock = () => {
    const now = Date.now();
    if (now - actionLockRef.current < 400) return false;
    actionLockRef.current = now;
    return true;
  };

  /** 中途结束一轮专注：只把已专注时长记入今日统计（不发奖励、不算完成轮次） */
  const settleInterruptedFocus = async (elapsed: number) => {
    const endedAt = new Date();
    const startedAt = new Date(endedAt.getTime() - elapsed * 1000);
    const chosen = targetRef.current;
    try {
      await focusService.recordInterruptedFocus({
        taskId: chosen.kind === "task" ? chosen.id : undefined,
        projectId:
          chosen.kind === "project" ? chosen.id : chosen.kind === "node" ? chosen.projectId : undefined,
        nodeId: chosen.kind === "node" ? chosen.id : undefined,
        targetTitle: chosen.kind === "free" ? undefined : chosen.title,
        startedAt: startedAt.toISOString(),
        endedAt: endedAt.toISOString(),
        durationMs: elapsed * 1000,
      });
      setTodayStats(await focusService.getTodayStats(todayKey()));
      toast.success(`本轮专注 ${formatFocusSpan(elapsed)} 已记入今日专注`);
    } catch {
      toast.error("没能记下这轮专注，再试一次");
    }
  };

  /** 本轮专注已有进度却要走人（重置 / 切换模式 / 退出房间）时：先确认，确认后结算已专注时长 */
  const confirmAbandonFocus = async (confirmLabel: string): Promise<boolean> => {
    if (timerMode !== "focus" || completed || selfSeconds <= 0) return true;
    const elapsed = selfSeconds;
    const ok = await confirmAction({
      title: "结束本轮专注？",
      message: `本轮已专注 ${formatFocusSpan(elapsed)}。结束后会把这段时间记入今日专注，但本轮不算完成、不会获得奖励。`,
      confirmLabel,
      cancelLabel: "继续专注",
      danger: true,
    });
    if (!ok) return false;
    await settleInterruptedFocus(elapsed);
    return true;
  };

  const toggleRunning = () => {
    if (!acquireActionLock()) return;
    if (!selfRunning && selfSeconds >= duration) {
      // 上一轮已经走完：再点一次从头开始新一轮
      completionGuardRef.current = false;
      setSelfSeconds(0);
      setSelfRunning(true);
      sound.play("complete");
      pushStartCheer();
      return;
    }
    const next = !selfRunning;
    if (next) completionGuardRef.current = false;
    setSelfRunning(next);
    sound.play(next ? "complete" : "toggle");
    if (next) pushStartCheer();
  };

  const resetTimer = async () => {
    if (!acquireActionLock()) return;
    const ok = await confirmAbandonFocus("结束本轮");
    if (!ok) return;
    completionGuardRef.current = false;
    setSelfSeconds(0);
    setSelfRunning(false);
    sound.play("toggle");
  };

  const switchMode = async (mode: "focus" | "rest") => {
    if (timerMode === mode) return;
    const ok = await confirmAbandonFocus("结束并切换");
    if (!ok) return;
    completionGuardRef.current = false;
    setTimerMode(mode);
    setSelfRunning(false);
    setSelfSeconds(0);
    sound.play("click");
  };

  const updateFocusMinutes = (value: number) => {
    setFocusMinutes(value);
    if (timerMode === "focus" && !selfRunning && selfSeconds >= value * 60) {
      completionGuardRef.current = false;
      setSelfSeconds(0);
    }
  };

  const updateBreakMinutes = (value: number) => {
    setBreakMinutes(value);
    if (timerMode === "rest" && !selfRunning && selfSeconds >= value * 60) {
      completionGuardRef.current = false;
      setSelfSeconds(0);
    }
  };

  const enterRoom = (next: StudyRoomDef) => {
    setPreviewOn(false);
    completionGuardRef.current = false;
    setRoom(next);
    setSelfSeconds(0);
    setTimerMode("focus");
    setSelfRunning(true);
    // 点击房间卡是一个用户手势：在这里同步启动白噪音
    ambient.setScene(ambientScene);
    ambient.setVolume(volume / 100);
    ambient.start();
  };

  const leaveRoom = async () => {
    if (!acquireActionLock()) return;
    const ok = await confirmAbandonFocus("结束并退出房间");
    if (!ok) return;
    sound.play("toggle");
    setSelfRunning(false);
    setSelfSeconds(0);
    setPickerOpen(false);
    setRoom(null);
    setCheerFeed([]);
    setCheers([]);
  };

  const sendCheer = (emoji: string) => {
    const event: CheerEvent = {
      id: createId("cheer"),
      name: selfName,
      emoji,
      text: pickCheerLine(),
      role: "self",
    };
    pushCheer(event, true);
    try {
      channelRef.current?.postMessage({
        type: "cheer",
        peer: { id: selfIdRef.current, name: selfName, emoji, text: event.text },
      } satisfies StudyMessage);
    } catch {
      /* 通道已关闭则忽略 */
    }
    if (!dnd) sound.play("click");
  };

  const handleJoinByCode = () => {
    const code = roomCode.trim().toLowerCase();
    if (!code) {
      toast.info("先输入一个房间号～");
      return;
    }
    const found = rooms.find((item) => item.id === code || roomCodeOf(item).toLowerCase() === code);
    if (!found) {
      toast.error("没有找到这个房间号，试试 0826 / 1024 / 3077");
      return;
    }
    sound.play("open");
    enterRoom(found);
  };

  const handleCreateRoom = () => {
    const next: StudyRoomDef = {
      id: createId("room"),
      name: "我的自习室",
      description: "和朋友们一起安静专注。",
      accent: "#5B7BA6",
      bots: [],
    };
    setCustomRooms((prev) => [...prev, next]);
    sound.play("open");
    enterRoom(next);
  };

  const handleInvite = () => {
    if (!room) return;
    const code = roomCodeOf(room);
    const text = `${window.location.origin}/study 房间号 #${code}`;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(text)
        .then(() => toast.success(`邀请链接已复制（房间号 #${code}）`))
        .catch(() => toast.info(`房间号：#${code}`));
    } else {
      toast.info(`房间号：#${code}`);
    }
  };

  const picker = (
    <StudyTargetPicker
      open={pickerOpen}
      onClose={() => setPickerOpen(false)}
      value={target}
      onChange={(next) => setTarget(next)}
    />
  );

  /* ------------------------------ 大厅 ------------------------------ */
  if (!room) {
    const visibleRooms = roomFilter === "friends" ? rooms.filter((r) => friendStudyingName(r) !== null) : rooms;
    const meta = targetMeta(target);

    return (
      <GamePage
        tone="#c9deee"
        icon="/ui/home/collection.webp"
        title="一起自习"
        subtitle="选好目标和时长，再走进一间自习室"
        actions={
          <>
            <div className="st-room-code">
              <input
                value={roomCode}
                onChange={(event) => setRoomCode(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") handleJoinByCode();
                }}
                placeholder="输入房间号"
                aria-label="输入房间号"
              />
              <button type="button" onClick={handleJoinByCode}>
                加入
              </button>
            </div>
            <button type="button" className="qp-btn primary" onClick={handleCreateRoom}>
              ＋ 新建自习室
            </button>
          </>
        }
      >
        <div className="st-lobby">
          <div className="st-lobby-main">
            <aside className="st-config" aria-label="本轮自习设置">
              <div className="st-config-block">
                <h3>
                  <span className="st-step">1</span>
                  这一轮学什么？
                </h3>
                <div className="st-target-card">
                  <span className="st-target-kind">{meta.tag}</span>
                  <strong className="st-target-title">{target.title}</strong>
                  <p className="st-target-sub">{meta.sub}</p>
                  <button
                    type="button"
                    className="qp-btn primary st-target-change"
                    onClick={() => setPickerOpen(true)}
                  >
                    选择 / 新建学习任务
                  </button>
                </div>
              </div>

              <div className="st-config-divider" />

              <div className="st-config-block">
                <h3>
                  <span className="st-step">2</span>
                  专注与休息多久？
                </h3>
                <div className="st-duration-grid">
                  <div className="st-duration-field">
                    <span>专注</span>
                    <MinuteStepper
                      label="专注时长"
                      value={focusMinutes}
                      onChange={updateFocusMinutes}
                      min={FOCUS_MIN}
                      max={FOCUS_MAX}
                    />
                  </div>
                  <div className="st-duration-field">
                    <span>休息</span>
                    <MinuteStepper
                      label="休息时长"
                      value={breakMinutes}
                      onChange={updateBreakMinutes}
                      min={BREAK_MIN}
                      max={BREAK_MAX}
                    />
                  </div>
                </div>
                <p className="st-config-note">
                  时长可自由调节（1–180 分钟）；进入房间后暂停时也能改。
                </p>
              </div>

              <div className="st-config-divider" />

              <div className="st-config-block">
                <h3>
                  <span className="st-step">3</span>
                  白噪音
                </h3>
                <SceneChips value={ambientScene} onChange={handleSceneChange} />
                <VolumeRow value={volume} onChange={handleVolumeChange} />
                <div className="st-config-note-row">
                  <p className="st-config-note">进入自习室后会真的播放，也可以先试听。</p>
                  <button
                    type="button"
                    className={cx("qp-btn ghost st-preview-btn", previewOn && "is-on")}
                    aria-pressed={previewOn}
                    onClick={togglePreview}
                  >
                    {previewOn ? "■ 停止试听" : "▶ 试听白噪音"}
                  </button>
                </div>
              </div>

              <div className="st-config-divider" />

              <div className="st-config-block">
                <h3>
                  <span className="st-step">4</span>
                  今天和谁一起学？
                </h3>
                <div className="st-companion-grid">
                  <button
                    type="button"
                    className={cx("st-companion", companion === "ai" && "is-active")}
                    aria-pressed={companion === "ai"}
                    onClick={() => {
                      setCompanion("ai");
                      sound.play("click");
                    }}
                  >
                    <img src="/ui/study-ai.webp" alt="" draggable={false} />
                    <strong>AI 伙伴</strong>
                    <span>小魔女会在旁边定时给你加油</span>
                    {companion === "ai" && (
                      <span className="st-companion-check" aria-hidden>
                        ✓
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    className={cx("st-companion", companion === "friends" && "is-active")}
                    aria-pressed={companion === "friends"}
                    onClick={() => {
                      setCompanion("friends");
                      sound.play("click");
                    }}
                  >
                    <img src="/ui/study-friends.webp" alt="" draggable={false} />
                    <strong>真人朋友</strong>
                    <span>相约同一间自习室，互相应援</span>
                    {companion === "friends" && (
                      <span className="st-companion-check" aria-hidden>
                        ✓
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </aside>

            <section className="st-lobby-rooms" aria-label="已有自习室">
              <div className="st-rooms-head">
                <h3>加入已有自习室</h3>
                <div className="st-room-filters">
                  <button
                    type="button"
                    className={cx("qp-tab small", roomFilter === "all" && "is-active")}
                    onClick={() => setRoomFilter("all")}
                  >
                    全部房间
                  </button>
                  <button
                    type="button"
                    className={cx("qp-tab small", roomFilter === "friends" && "is-active")}
                    onClick={() => setRoomFilter("friends")}
                  >
                    好友在学
                  </button>
                </div>
              </div>

              {visibleRooms.map((item, index) => {
                const visual = ROOM_VISUALS[item.id] ?? {
                  image: "/ui/study-library.webp",
                  bg: "#e0eeda",
                  tags: ["自定义房间"],
                  focus: 50,
                };
                const online = 1 + item.bots.length;
                const friendName = friendStudyingName(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={cx("st-room-card", index === 0 && "is-featured")}
                    style={{ "--room-bg": visual.bg } as CSSProperties}
                    onClick={() => {
                      sound.play("open");
                      enterRoom(item);
                    }}
                  >
                    <span className="st-room-art">
                      <img src={visual.image} alt="" draggable={false} />
                    </span>
                    <span className="st-room-info">
                      <span className="st-room-name-row">
                        <span className="st-room-name">{item.name}</span>
                        {friendName && <span className="st-room-status">{friendName}在学</span>}
                      </span>
                      <span className="st-room-sub">
                        在线 {online} 人 · 专注值 {visual.focus}
                      </span>
                      <span className="st-room-tags">
                        {visual.tags.map((tag) => (
                          <span key={tag} className="st-room-tag">
                            {tag}
                          </span>
                        ))}
                      </span>
                    </span>
                    <span className="st-room-enter">进入房间</span>
                  </button>
                );
              })}
            </section>
          </div>
        </div>
        {picker}
      </GamePage>
    );
  }

  /* ------------------------------ 房间 ------------------------------ */
  const peerList: Participant[] = Object.values(peers)
    .filter((p) => p.room === room.id)
    .map((p) => ({
      id: p.id,
      name: p.name,
      emoji: p.emoji,
      color: p.color,
      isSelf: false,
      isBot: false,
      focusMinutes: p.focusMinutes,
      state: p.state,
    }));

  const selfState: ParticipantState =
    timerMode === "rest" && selfRunning ? "resting" : selfRunning ? "focusing" : "idle";
  const selfParticipant: Participant = {
    id: selfIdRef.current,
    name: selfName,
    emoji: "🪴",
    color: "#A8B99D",
    isSelf: true,
    isBot: false,
    focusMinutes: Math.floor(selfSeconds / 60),
    state: selfState,
  };

  const participants: Participant[] = [selfParticipant, ...bots, ...peerList];
  const remaining = Math.max(0, duration - selfSeconds);
  const progress = Math.min(100, (selfSeconds / duration) * 100);
  const code = roomCodeOf(room);
  const meta = targetMeta(target);
  const stateStyle = (state: ParticipantState): CSSProperties =>
    (state === "focusing"
      ? { "--state-bg": "#dbf1dc", "--state-ink": "#217861" }
      : state === "resting"
        ? { "--state-bg": "#ffe3b5", "--state-ink": "#86521c" }
        : { "--state-bg": "#e5e6f8", "--state-ink": "#354d7a" }) as CSSProperties;

  return (
    <div className="st-room">
      <div className="st-room-top">
        <div className="st-room-badge">
          <strong>{room.name}</strong>
          <span className="st-room-online">● {participants.length} 人在线</span>
          <span className="st-room-code-text"># {code}</span>
        </div>
        <div className="st-room-top-actions">
          <button type="button" className="st-room-invite" onClick={handleInvite}>
            ＋ 邀请好友
          </button>
          <button type="button" className="st-room-leave" onClick={leaveRoom}>
            退出房间
          </button>
        </div>
      </div>

      <div className="st-room-grid">
        <section className="st-timer-panel" aria-label="我的番茄钟">
          <div className="st-timer-modes">
            <button
              type="button"
              className={cx("st-timer-mode", timerMode === "focus" && "is-active")}
              onClick={() => switchMode("focus")}
            >
              熬制魔药
            </button>
            <button
              type="button"
              className={cx("st-timer-mode", timerMode === "rest" && "is-active")}
              onClick={() => switchMode("rest")}
            >
              休息 {breakMinutes} 分钟
            </button>
          </div>
          <div className="st-timer-clock" aria-live="off">
            {formatTimer(remaining)}
          </div>
          <div className="st-timer-track" aria-hidden>
            <span style={{ width: `${progress}%` }} />
          </div>

          <div className="st-timer-target-card">
            <span className="st-timer-target-label">{meta.tag}</span>
            <strong className="st-timer-target-title">{target.title}</strong>
            <span className="st-timer-target-kind">{meta.sub}</span>
            <button
              type="button"
              className="st-timer-change"
              disabled={selfRunning}
              onClick={() => setPickerOpen(true)}
            >
              更换目标
            </button>
          </div>

          <div className="st-timer-durations">
            <div className="st-duration-field">
              <span>专注</span>
              <MinuteStepper
                label="专注时长"
                value={focusMinutes}
                onChange={updateFocusMinutes}
                min={FOCUS_MIN}
                max={FOCUS_MAX}
                disabled={selfRunning}
              />
            </div>
            <div className="st-duration-field">
              <span>休息</span>
              <MinuteStepper
                label="休息时长"
                value={breakMinutes}
                onChange={updateBreakMinutes}
                min={BREAK_MIN}
                max={BREAK_MAX}
                disabled={selfRunning}
              />
            </div>
          </div>
          {selfRunning && <p className="st-timer-lock-note">计时中：暂停后可以调整时长或更换目标</p>}

          <div className="st-timer-actions">
            <button type="button" className="is-main" onClick={toggleRunning}>
              {selfRunning ? "暂停" : completed ? "再来一轮" : selfSeconds > 0 ? "继续" : "开始"}
            </button>
            <button type="button" className="is-sub" onClick={resetTimer}>
              重置
            </button>
          </div>
          <p className="st-timer-summary">
            今日已完成 {todayStats.rounds} 轮 · {todayStats.minutes} 分钟
          </p>
          <p className="st-timer-drop-hint">
            <Sparkles size={13} aria-hidden />
            <span>单次专注越久，越容易掉落未拥有的或更高品级的物品</span>
          </p>
        </section>

        <aside className="st-members-panel" aria-label="我的同窗与加油墙">
          <div className="st-members-head">
            <span>我的同窗</span>
            <span>{participants.length} 人</span>
          </div>
          <div className="st-members-list">
            {participants.map((p) => (
              <div key={p.id} className="st-member">
                <span
                  className="st-member-avatar"
                  style={{ background: p.isSelf ? "#cdebe0" : `${p.color}33` }}
                >
                  {p.isSelf ? (
                    <img src={avatarUrl} alt="" draggable={false} />
                  ) : (
                    <span aria-hidden>{p.emoji}</span>
                  )}
                </span>
                <span className="st-member-name">{p.isSelf ? "我" : p.name}</span>
                <span className="st-member-state" style={stateStyle(p.state)}>
                  {STATE_LABELS[p.state]}
                </span>
              </div>
            ))}
          </div>

          <div className="st-cheer-wall">
            <div className="st-cheer-wall-head">
              <strong>加油墙</strong>
              <span>大家的鼓励会留在这里</span>
            </div>
            <div className="st-cheer-feed" aria-live="polite">
              {cheerFeed.length === 0 ? (
                <p className="st-cheer-feed-empty">还没有人说话，点下面的表情给大家加加油吧。</p>
              ) : (
                cheerFeed.map((c) => (
                  <div
                    key={c.id}
                    className={cx("st-cheer-feed-item", c.role === "self" && "is-self", c.role === "ai" && "is-ai")}
                  >
                    <span className="st-cheer-feed-emoji" aria-hidden>
                      {c.emoji}
                    </span>
                    <p className="st-cheer-feed-text">
                      <strong>{c.role === "self" ? "我" : c.name}</strong>
                      {c.text ?? "送来一颗加油星！"}
                    </p>
                  </div>
                ))
              )}
            </div>
            <div className="st-cheer-bar" aria-label="发送应援">
              {CHEER_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="st-cheer-btn"
                  onClick={() => sendCheer(emoji)}
                  aria-label={`发送应援 ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

      <div className="st-room-bottom">
        <div className="st-audio-bar" aria-label="白噪音与提醒">
          <div className="st-audio-field st-audio-scenes">
            <SceneChips value={ambientScene} onChange={handleSceneChange} />
          </div>
          <div className="st-audio-field">
            <VolumeRow value={volume} onChange={handleVolumeChange} />
          </div>
          <button
            type="button"
            className={cx("st-audio-toggle", dnd && "is-on")}
            aria-pressed={dnd}
            onClick={() => {
              setDnd((v) => !v);
              sound.play("toggle");
            }}
          >
            {dnd ? "🔕 免打扰 · 开" : "🔔 免打扰 · 关"}
          </button>
          <button
            type="button"
            className={cx("st-audio-toggle", remindOn && "is-on")}
            aria-pressed={remindOn}
            onClick={() => {
              setRemindOn((v) => !v);
              sound.play("toggle");
            }}
          >
            {remindOn ? "⏰ 到点提醒 · 开" : "🔇 到点提醒 · 关"}
          </button>
        </div>
      </div>

      <div className="st-room-cheers" aria-live="polite">
        {cheers.map((c) => (
          <span
            key={c.id}
            className={cx("st-room-cheer", c.role === "ai" && "is-ai", c.role === "self" && "is-self")}
          >
            <span className="st-room-cheer-emoji" aria-hidden>
              {c.emoji}
            </span>
            <small>
              <strong>{c.role === "self" ? "我" : c.name}</strong>：{c.text ?? "送来一颗加油星！"}
            </small>
          </span>
        ))}
      </div>

      {picker}
    </div>
  );
}
