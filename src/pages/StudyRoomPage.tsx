import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { renderAvatar } from "../assets/avatarArt";
import { createId } from "../domain/id";
import { todayKey } from "../domain/date";
import { focusService } from "../services/focusService";
import { sound } from "../services/soundService";
import { taskService } from "../services/taskService";
import type { Task } from "../types";
import {
  BOT_TICK_MS,
  CHEER_EMOJIS,
  PEER_HEARTBEAT_MS,
  PEER_TIMEOUT_MS,
  STUDY_CHANNEL_NAME,
  STUDY_ROOMS,
  initialBotFocus,
  simulateBotTick,
  type CheerEvent,
  type Participant,
  type ParticipantState,
  type StudyMessage,
  type StudyRoomDef,
} from "../services/studyRoomService";
import { useAvatarStore } from "../stores/useAvatarStore";
import { useUserStore } from "../stores/useUserStore";
import { toast } from "../stores/useUIStore";
import { cx } from "../utils/cx";
import { GamePage } from "../components/layout/GamePage";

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

const ROOM_VISUALS: Record<string, { image: string; bg: string; tags: string[]; status?: string; focus: number }> = {
  night: {
    image: "/ui/study-night.webp",
    bg: "#e0e8fb",
    tags: ["静音自习", "窗外细雨"],
    status: "小夏在学",
    focus: 82,
  },
  morning: {
    image: "/ui/study-morning.webp",
    bg: "#ffe6cd",
    tags: ["晨读", "林间鸟鸣"],
    focus: 64,
  },
  library: {
    image: "/ui/study-library.webp",
    bg: "#e0eeda",
    tags: ["深度专注", "翻书声"],
    focus: 91,
  },
};

const FOCUS_SECONDS = 25 * 60;
const REST_SECONDS = 5 * 60;
const AMBIENT_NAMES = ["窗外细雨", "林间鸟鸣", "翻书声"];
const BREAK_MODES = ["25 分钟 / 5 分钟", "50 分钟 / 10 分钟"];
const FOCUS_TARGETS = ["读完《小王子》第五章", "整理今天的学习笔记", "完成一轮深度专注"];

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function roomCodeOf(room: StudyRoomDef): string {
  if (room.id === "night") return "0826";
  if (room.id === "morning") return "1024";
  if (room.id === "library") return "3077";
  return room.id.slice(-4).toUpperCase();
}

/** 线上自习室（demo）：大厅 + 夜晚书房房间。 */
export function StudyRoomPage() {
  const profile = useUserStore((s) => s.profile);
  const avatarConfig = useAvatarStore((s) => s.config);
  const avatarUrl = useMemo(() => renderAvatar(avatarConfig, 56), [avatarConfig]);

  const selfIdRef = useRef(createId("peer"));
  const selfSecondsRef = useRef(0);
  const selfRunningRef = useRef(false);
  const selectedTaskIdRef = useRef("");
  const roomRef = useRef<StudyRoomDef | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const [customRooms, setCustomRooms] = useState<StudyRoomDef[]>([]);
  const [room, setRoom] = useState<StudyRoomDef | null>(null);
  const [peers, setPeers] = useState<Record<string, PeerInfo>>({});
  const [bots, setBots] = useState<(Participant & { restTicksLeft: number })[]>([]);
  const [cheers, setCheers] = useState<CheerEvent[]>([]);
  const [selfSeconds, setSelfSeconds] = useState(0);
  const [selfRunning, setSelfRunning] = useState(false);
  const [timerMode, setTimerMode] = useState<"focus" | "rest">("focus");

  // 大厅设置
  const [companion, setCompanion] = useState<"ai" | "friends">("friends");
  const [focusTarget, setFocusTarget] = useState("读完《小王子》第五章");
  const [focusTasks, setFocusTasks] = useState<Task[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [todayStats, setTodayStats] = useState<{ rounds: number; minutes: number }>({ rounds: 0, minutes: 0 });
  const [breakMode, setBreakMode] = useState(BREAK_MODES[0]!);
  const [ambientName, setAmbientName] = useState(AMBIENT_NAMES[0]!);
  const [remindOn, setRemindOn] = useState(true);
  const [dnd, setDnd] = useState(false);
  const [roomFilter, setRoomFilter] = useState<"all" | "friends">("all");
  const [roomCode, setRoomCode] = useState("");

  const selfName = profile?.nickname?.trim() || "小屋主人";
  const rooms = useMemo(() => [...STUDY_ROOMS, ...customRooms], [customRooms]);

  useEffect(() => {
    selfSecondsRef.current = selfSeconds;
  }, [selfSeconds]);
  useEffect(() => {
    selfRunningRef.current = selfRunning;
  }, [selfRunning]);
  useEffect(() => {
    selectedTaskIdRef.current = selectedTaskId;
  }, [selectedTaskId]);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  // 自己的专注计时器
  useEffect(() => {
    if (!selfRunning) return;
    const timer = window.setInterval(() => setSelfSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [selfRunning]);

  // 修改1：加载今日待办任务供番茄钟绑定；并读取今日专注统计（替换原硬编码）
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const todayTasks = await taskService.getTasks(todayKey());
        if (!cancelled) setFocusTasks(todayTasks.filter((t) => t.status === "pending"));
        const stats = await focusService.getTodayStats(todayKey());
        if (!cancelled) setTodayStats(stats);
      } catch {
        // 加载失败时保持空列表，不影响番茄钟使用
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const focusDuration = breakMode === BREAK_MODES[1] ? 50 * 60 : FOCUS_SECONDS;
  const duration = timerMode === "focus" ? focusDuration : REST_SECONDS;
  useEffect(() => {
    if (selfSeconds < duration) return;
    setSelfRunning(false);
    if (timerMode === "focus") {
      // 修改1 + m05638：番茄钟倒计时真实走完 → 记录专注会话（绑定任务），以「熬制魔药」呈现，不引入数值系统
      const taskId = selectedTaskIdRef.current;
      const endedAt = new Date();
      const startedAt = new Date(endedAt.getTime() - duration * 1000);
      void focusService
        .recordCompletedFocus({
          taskId: taskId || undefined,
          startedAt: startedAt.toISOString(),
          endedAt: endedAt.toISOString(),
          durationMs: duration * 1000,
        })
        .then(() => focusService.getTodayStats(todayKey()))
        .then((stats) => setTodayStats(stats))
        .catch(() => {});
      toast.success(taskId ? "魔药熬好了！这轮专注已记下" : "魔药熬好了！休息一下吧");
      sound.play("complete");
    } else {
      toast.info("休息结束，继续加油");
      sound.play("open");
    }
  }, [selfSeconds, duration, timerMode]);

  const pushCheer = useCallback((event: CheerEvent) => {
    setCheers((prev) => [...prev.slice(-5), event]);
    window.setTimeout(() => {
      setCheers((prev) => prev.filter((c) => c.id !== event.id));
    }, 2600);
  }, []);

  // 加入房间：BroadcastChannel 联机 + 心跳 + bots 模拟
  useEffect(() => {
    if (!room) {
      setBots([]);
      return;
    }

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
    const botTimer = window.setInterval(() => {
      setBots((prev) => prev.map((b) => simulateBotTick(b, Math.random())));
      if (Math.random() < 0.15) {
        const def = room.bots[Math.floor(Math.random() * room.bots.length)];
        if (def) {
          const emoji = CHEER_EMOJIS[Math.floor(Math.random() * CHEER_EMOJIS.length)];
          pushCheer({ id: createId("cheer"), name: def.name, emoji: emoji ?? "👏" });
        }
      }
    }, BOT_TICK_MS);

    let channel: BroadcastChannel | null = null;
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
          pushCheer({ id: createId("cheer"), name: msg.peer.name, emoji: msg.peer.emoji });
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

      const heartbeat = window.setInterval(() => {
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

      return () => {
        post({ type: "bye", peer: { id: selfIdRef.current } });
        window.clearInterval(heartbeat);
        window.clearInterval(botTimer);
        channel?.close();
        channelRef.current = null;
      };
    }

    return () => {
      window.clearInterval(botTimer);
    };
  }, [room, pushCheer, selfName]);

  const enterRoom = (next: StudyRoomDef) => {
    setRoom(next);
    setSelfSeconds(0);
    setTimerMode("focus");
    setSelfRunning(true);
  };

  const sendCheer = (emoji: string) => {
    pushCheer({ id: createId("cheer"), name: selfName, emoji });
    channelRef.current?.postMessage({
      type: "cheer",
      peer: { id: selfIdRef.current, name: selfName, emoji },
    } satisfies StudyMessage);
    if (!dnd) sound.play("click");
  };

  const handleJoinByCode = () => {
    const code = roomCode.trim().toLowerCase();
    if (!code) {
      toast.info("先输入一个房间号～");
      return;
    }
    const target = rooms.find(
      (item) => item.id === code || roomCodeOf(item).toLowerCase() === code,
    );
    if (!target) {
      toast.error("没有找到这个房间号，试试 0826 / 1024 / 3077");
      return;
    }
    sound.play("open");
    enterRoom(target);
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

  /* ------------------------------ 大厅 ------------------------------ */
  if (!room) {
    const visibleRooms =
      roomFilter === "friends" ? rooms.filter((r) => r.bots.length > 0) : rooms;

    return (
      <GamePage
        tone="#c9deee"
        icon="/ui/home/collection.webp"
        title="一起自习"
        subtitle="选择自习室"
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
            <aside className="st-config">
              <div>
                <h3>今天和谁一起学？</h3>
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
                    <span>随时陪学，定时鼓励</span>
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
                    <span>相约同一间自习室</span>
                    {companion === "friends" && (
                      <span className="st-companion-check" aria-hidden>
                        ✓
                      </span>
                    )}
                  </button>
                </div>
              </div>

              <div className="st-friend-row">
                <span>🪴 小满 · 在线</span>
                <span>选择好友 ›</span>
              </div>

              <div className="st-config-divider" />

              <div>
                <h3>专注设置</h3>
                <div className="st-setting-row">
                  <span>本轮目标</span>
                  <select
                    className="st-setting-select"
                    value={focusTarget}
                    onChange={(e) => {
                      setFocusTarget(e.target.value);
                      sound.play("click");
                    }}
                  >
                    {FOCUS_TARGETS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="st-setting-row">
                  <span>专注 / 休息</span>
                  <select
                    className="st-setting-select"
                    value={breakMode}
                    onChange={(e) => {
                      setBreakMode(e.target.value);
                      sound.play("click");
                    }}
                  >
                    {BREAK_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="st-setting-row">
                  <span>背景音</span>
                  <select
                    className="st-setting-select"
                    value={ambientName}
                    onChange={(e) => {
                      setAmbientName(e.target.value);
                      sound.play("click");
                    }}
                  >
                    {AMBIENT_NAMES.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="st-setting-row">
                  <span>到点提醒</span>
                  <button
                    type="button"
                    className={cx("petp-switch", remindOn && "is-on")}
                    aria-label="到点提醒"
                    aria-pressed={remindOn}
                    onClick={() => {
                      setRemindOn((v) => !v);
                      sound.play("toggle");
                    }}
                  />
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
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={cx("st-room-card", index === 0 && "is-featured")}
                    style={{ "--room-bg": visual.bg } as React.CSSProperties}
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
                        {visual.status && <span className="st-room-status">{visual.status}</span>}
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
          <button
            type="button"
            className="st-room-leave"
            onClick={() => {
              sound.play("toggle");
              setSelfRunning(false);
              setRoom(null);
            }}
          >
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
              onClick={() => {
                if (timerMode === "focus") return;
                setTimerMode("focus");
                setSelfRunning(false);
                setSelfSeconds(0);
                sound.play("click");
              }}
            >
              熬制魔药
            </button>
            <button
              type="button"
              className={cx("st-timer-mode", timerMode === "rest" && "is-active")}
              onClick={() => {
                if (timerMode === "rest") return;
                setTimerMode("rest");
                setSelfRunning(false);
                setSelfSeconds(0);
                sound.play("click");
              }}
            >
              休息 5 分钟
            </button>
          </div>
          <div className="st-timer-clock" aria-live="off">
            {formatTimer(remaining)}
          </div>
          <div className="st-timer-track" aria-hidden>
            <span style={{ width: `${progress}%` }} />
          </div>
          <div className="st-timer-target">
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              这轮为哪个任务熬药？
              <select
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                style={{
                  font: "inherit",
                  padding: "6px 8px",
                  borderRadius: 8,
                  border: "1px solid rgba(84,70,58,0.25)",
                  background: "rgba(255,252,246,0.9)",
                  color: "#54463A",
                }}
              >
                <option value="">自由专注（不绑定任务）</option>
                {focusTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="st-timer-actions">
            <button
              type="button"
              className="is-main"
              onClick={() => {
                setSelfRunning((v) => !v);
                sound.play(selfRunning ? "toggle" : "complete");
              }}
            >
              {selfRunning ? "暂停" : "继续"}
            </button>
            <button
              type="button"
              className="is-sub"
              onClick={() => {
                setSelfSeconds(0);
                setSelfRunning(false);
                sound.play("toggle");
              }}
            >
              结束
            </button>
          </div>
          <p className="st-timer-summary">
            今日已完成 {todayStats.rounds} 轮 · {todayStats.minutes} 分钟
          </p>
        </section>

        <div aria-hidden />

        <aside className="st-members-panel" aria-label="我的同窗">
          <div className="st-members-head">
            <span>我的同窗</span>
            <span>{participants.length} 人</span>
          </div>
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
              <span className="st-member-name">
                {p.isSelf ? "我" : p.name}
              </span>
              <span className="st-member-state" style={stateStyle(p.state)}>
                {STATE_LABELS[p.state]}
              </span>
            </div>
          ))}
        </aside>
      </div>

      <div className="st-room-bottom">
        <div className="st-cheer-bar" aria-label="发送应援">
          <p>给同窗应援</p>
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

        <div className="st-audio-bar">
          <label className="st-audio-field">
            <span aria-hidden>♫</span>
            <select
              className="st-audio-select"
              value={ambientName}
              onChange={(e) => {
                setAmbientName(e.target.value);
                sound.play("click");
              }}
            >
              {AMBIENT_NAMES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="st-audio-field">
            <span>免打扰</span>
            <select
              className="st-audio-select"
              value={dnd ? "on" : "off"}
              onChange={(e) => {
                setDnd(e.target.value === "on");
                sound.play("toggle");
              }}
            >
              <option value="off">关</option>
              <option value="on">开</option>
            </select>
          </label>
          <label className="st-audio-field">
            <span>计时</span>
            <select
              className="st-audio-select"
              value={breakMode}
              onChange={(e) => {
                setBreakMode(e.target.value);
                sound.play("click");
              }}
            >
              {BREAK_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="st-room-cheers" aria-live="polite">
        {cheers.map((c) => (
          <span key={c.id} className="st-room-cheer">
            {c.emoji}
            <small>{c.name} 送来一颗加油星！</small>
          </span>
        ))}
      </div>

    </div>
  );
}
