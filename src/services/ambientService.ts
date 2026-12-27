/**
 * 白噪音：循环播放 CC0 真实录音的自习环境音。
 *
 * 场景：
 * - rain     窗外细雨：轻雨录音
 * - forest   林间鸟鸣：鸟鸣 + 风过树梢 两层循环
 * - pages    书桌写字：很轻的房间底噪 + 写字声 + 偶尔翻页、喝水后轻放杯子
 * - campfire 炉火小屋：柴火噼啪录音
 * - stream   溪畔微风：溪水 + 微风 两层循环
 *
 * 设计取舍：
 * - 素材放在 public/audio/ambient/（AAC .m4a 48kHz 立体声 96kbps），
 *   全部是 CC0 公有领域录音，来源见 public/audio/ambient/CREDITS.md。
 * - 首次播放时才 fetch + decodeAudioData；用 Web Audio 循环层叠 + 场景淡入淡出。
 *   某个层加载失败时只丢那一层；全部失败（离线/解码失败）时退回一层很轻的合成底噪，不打断计时。
 * - 书桌场景的三组一次性音效各自独立排程：写字声放完再隔几秒接着写（避免长录音互相叠在一起），
 *   翻页、喝水（随后放杯）按各自的随机间隔偶尔出现，不会挤在同一时刻。
 * - 浏览器要求用户手势后才能发声：首次需要点击/按键时自动解锁 AudioContext。
 * - 白噪音与操作音效（soundService）互相独立，可分别开关。
 * - 页面隐藏时暂停并停止排程，回到页面后继续，避免切走标签后还在响。
 */

const AMBIENT_MASTER_GAIN = 0.9;
const AUDIO_BASE = "/audio/ambient/";
const SCENE_FADE_IN = 0.9;
const SCENE_FADE_OUT = 0.45;

export type AmbientScene = "rain" | "forest" | "pages" | "campfire" | "stream";

export interface AmbientSceneDef {
  id: AmbientScene;
  label: string;
  hint: string;
  emoji: string;
}

export const AMBIENT_SCENES: AmbientSceneDef[] = [
  { id: "rain", label: "窗外细雨", hint: "细雨轻敲窗台，适合安静专注", emoji: "🌧" },
  { id: "forest", label: "林间鸟鸣", hint: "风过树梢，鸟声远远近近", emoji: "🌿" },
  { id: "pages", label: "书桌写字", hint: "笔尖沙沙写字，偶尔翻页、抿一口水", emoji: "✍️" },
  { id: "campfire", label: "炉火小屋", hint: "柴火轻轻噼啪，像坐在壁炉边", emoji: "🔥" },
  { id: "stream", label: "溪畔微风", hint: "溪水缓缓流过，微风拂过草岸", emoji: "💧" },
];

export const DEFAULT_AMBIENT_SCENE: AmbientScene = "rain";

const SCENE_IDS: AmbientScene[] = AMBIENT_SCENES.map((scene) => scene.id);

interface LoopLayerDef {
  file: string;
  /** 该层相对场景总线的增益（0~1） */
  gain: number;
  /** 立体声位置 -1~1，轻微偏移让两层叠在一起更自然 */
  pan?: number;
}

/** 一组随机触发的短音效；播放后可以延迟再跟一组 followUp（例：喝一口水 → 把杯子轻放回桌面） */
interface OneShotDef {
  /** 分组名，只用于识别与调试 */
  id: string;
  files: string[];
  /** 与 files 一一对应的增益（用于把响度不同的录音拉齐） */
  gains: number[];
  /** 两次触发之间的随机间隔（毫秒） */
  minDelayMs: number;
  maxDelayMs: number;
  /** 首次触发前的随机等待；不填时沿用 minDelayMs~maxDelayMs */
  initialMinDelayMs?: number;
  initialMaxDelayMs?: number;
  /** true 时在上一次录音播完后再等间隔（写字这类长录音用，避免首尾叠在一起） */
  afterEnd?: boolean;
  /** 声像随机范围 ±panRange；默认 0.35 */
  panRange?: number;
  /** 播放后延迟一段时间再触发的音效组 */
  followUp?: {
    files: string[];
    gains: number[];
    minDelayMs: number;
    maxDelayMs: number;
    panRange?: number;
  };
}

interface SceneRecipe {
  layers: LoopLayerDef[];
  /** 随机触发的短音效分组（如写字、翻页、喝水） */
  oneShots?: OneShotDef[];
}

/**
 * 各场景的素材配方。文件名在 public/audio/ambient/ 下。
 * 增益按实测响度（mean ≈ -19~-22 dBFS）设置，叠加后大约 -24 dBFS，作背景不抢注意力。
 */
const SCENE_RECIPES: Record<AmbientScene, SceneRecipe> = {
  rain: {
    layers: [{ file: "rain.m4a", gain: 0.62 }],
  },
  forest: {
    layers: [
      { file: "forest-birds.m4a", gain: 0.5, pan: -0.12 },
      { file: "forest-wind.m4a", gain: 0.32, pan: 0.14 },
    ],
  },
  pages: {
    // 书桌场景：底噪压得很低，写字声是主角；翻页、喝水各自偶尔出现
    layers: [{ file: "library-room.m4a", gain: 0.1 }],
    oneShots: [
      {
        // 写字声：三遍不同笔触的录音轮换，放完再隔 5~12 秒接着写
        id: "writing",
        files: ["write-1.m4a", "write-2.m4a", "write-3.m4a"],
        gains: [0.62, 0.62, 0.62],
        minDelayMs: 5000,
        maxDelayMs: 12000,
        initialMinDelayMs: 600,
        initialMaxDelayMs: 1800,
        afterEnd: true,
        panRange: 0.1,
      },
      {
        // 翻页：22~58 秒翻一次，偶尔连着翻两下
        id: "page-turn",
        files: ["page-1.m4a", "page-2.m4a", "page-3.m4a", "page-4.m4a"],
        gains: [0.83, 0.39, 0.55, 0.63],
        minDelayMs: 22000,
        maxDelayMs: 58000,
        initialMinDelayMs: 9000,
        initialMaxDelayMs: 24000,
        panRange: 0.25,
      },
      {
        // 喝一口水，过 0.7~1.8 秒把杯子轻轻放回桌面
        id: "sip",
        files: ["sip-1.m4a", "sip-2.m4a", "sip-3.m4a"],
        gains: [0.71, 0.64, 0.68],
        minDelayMs: 75000,
        maxDelayMs: 170000,
        initialMinDelayMs: 45000,
        initialMaxDelayMs: 90000,
        panRange: 0.2,
        followUp: {
          files: ["cup-1.m4a", "cup-2.m4a"],
          gains: [0.55, 0.28],
          minDelayMs: 700,
          maxDelayMs: 1800,
          panRange: 0.2,
        },
      },
    ],
  },
  campfire: {
    layers: [{ file: "campfire.m4a", gain: 0.58 }],
  },
  stream: {
    layers: [
      { file: "stream.m4a", gain: 0.55, pan: -0.06 },
      { file: "forest-wind.m4a", gain: 0.16, pan: 0.2 },
    ],
  },
};

const GESTURE_EVENTS: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "touchstart", "wheel"];

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as typeof window & { webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** 解码后的音频缓存：同一 URL 只下载/解码一次，反复开关白噪音不重复拉取 */
const bufferCache = new Map<string, Promise<AudioBuffer>>();

function loadBuffer(ctx: AudioContext, file: string): Promise<AudioBuffer> {
  const key = `${AUDIO_BASE}${file}|${ctx.sampleRate}`;
  const cached = bufferCache.get(key);
  if (cached) return cached;
  const pending = fetch(`${AUDIO_BASE}${file}`)
    .then((res) => {
      if (!res.ok) throw new Error(`白噪音加载失败：${res.status}`);
      return res.arrayBuffer();
    })
    .then(
      (data) =>
        new Promise<AudioBuffer>((resolve, reject) => {
          ctx.decodeAudioData(data, resolve, reject);
        }),
    )
    .catch((error: unknown) => {
      bufferCache.delete(key);
      throw error;
    });
  bufferCache.set(key, pending);
  return pending;
}

/** 离线兜底：首尾可循环的粉噪缓冲（Kellet 近似），只在素材全部加载失败时使用 */
function createLoopablePinkNoise(ctx: AudioContext, seconds: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * seconds));
  const fade = Math.min(Math.floor(sampleRate * 0.5), Math.floor(length / 2));
  const raw = new Float32Array(length + fade);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }

  // 把尾部淡入到开头，循环点没有咔哒声
  for (let i = 0; i < fade; i += 1) {
    const t = i / fade;
    raw[i] = raw[i] * t + raw[length + i] * (1 - t);
  }

  const buffer = ctx.createBuffer(1, length, sampleRate);
  buffer.getChannelData(0).set(raw.subarray(0, length));
  return buffer;
}

function disconnectSafely(...nodes: Array<AudioNode | null | undefined>): void {
  for (const node of nodes) {
    try {
      node?.disconnect();
    } catch {
      // 已经断开则忽略
    }
  }
}

function stopSafely(...sources: AudioScheduledSourceNode[]): void {
  for (const source of sources) {
    try {
      source.stop();
    } catch {
      // 已经停止则忽略
    }
  }
}

interface ShotBuffer {
  buffer: AudioBuffer;
  gain: number;
}

interface ShotGroup {
  def: OneShotDef;
  shots: ShotBuffer[];
  followUp: ShotBuffer[] | null;
  lastIndex: number;
  lastFollowUpIndex: number;
}

interface ActiveScene {
  token: number;
  gain: GainNode;
  disposers: (() => void)[];
  /** 已加载完成的短音效分组；场景没有 oneShots 时为 null */
  groups: ShotGroup[] | null;
}

function randomBetween(min: number, max: number): number {
  if (max <= min) return min;
  return min + Math.random() * (max - min);
}

function loadShotBuffer(ctx: AudioContext, file: string, gain: number): Promise<ShotBuffer | null> {
  return loadBuffer(ctx, file).then(
    (buffer) => ({ buffer, gain }),
    () => null,
  );
}

class AmbientService {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private scene: AmbientScene = DEFAULT_AMBIENT_SCENE;
  private volume = 1;
  private desired = false;
  private buildToken = 0;
  /** 当前正在发声的场景图（含淡出中的旧场景由 disposers 自行收尾） */
  private active: ActiveScene | null = null;
  private scheduled = false;
  private timers = new Set<number>();
  private gestureUnlock: (() => void) | null = null;
  private visibilityBound = false;

  isSupported(): boolean {
    return getAudioContextCtor() !== null;
  }

  /** 当前是否处于「想要播放」状态（浏览器可能尚未解锁音频） */
  isRunning(): boolean {
    return this.desired;
  }

  getScene(): AmbientScene {
    return this.scene;
  }

  getVolume(): number {
    return this.volume;
  }

  /** 切换环境音场景；正在播放时会淡出旧场景、淡入新场景 */
  setScene(scene: AmbientScene): void {
    if (!SCENE_IDS.includes(scene) || this.scene === scene) return;
    this.scene = scene;
    if (!this.desired) return;
    if (this.ctx && this.master) this.buildScene();
  }

  /** 设置音量（0~1），带短促平滑过渡，避免爆音 */
  setVolume(volume: number): void {
    const next = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;
    this.volume = next;
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    try {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(Math.max(0.0001, AMBIENT_MASTER_GAIN * next), now, 0.12);
    } catch {
      // 音量过渡失败时忽略
    }
  }

  /** 开始/继续环境音；重复调用是幂等的 */
  start(): void {
    if (this.desired) return;
    this.desired = true;
    if (!getAudioContextCtor() || typeof window === "undefined") return;
    this.bindVisibility();

    const ctx = this.ensureGraph();
    if (!ctx) return;

    const handleStateChange = () => {
      if (!this.desired || this.ctx !== ctx) return;
      if (ctx.state === "running" && !document.hidden) {
        this.beginScheduling();
      } else if (ctx.state === "suspended" && !document.hidden) {
        // 被系统挂起时先停掉已排好的音效，恢复后从新一轮排程开始
        this.clearTimers();
        this.scheduled = false;
        this.bindGestureUnlock();
      }
    };
    ctx.onstatechange = handleStateChange;

    this.buildScene();
    if (ctx.state === "running" && !document.hidden) {
      this.beginScheduling();
    } else {
      this.bindGestureUnlock();
      void ctx.resume().catch(() => undefined);
    }
  }

  /** 停止环境音并释放音频资源；重复调用是幂等的 */
  stop(): void {
    if (!this.desired && !this.ctx && !this.gestureUnlock) return;
    this.desired = false;
    this.scheduled = false;
    this.buildToken += 1;
    this.clearTimers();
    this.unbindGestureUnlock();
    this.unbindVisibility();

    const ctx = this.ctx;
    const master = this.master;
    const active = this.active;
    this.ctx = null;
    this.master = null;
    this.active = null;
    if (!ctx) return;
    ctx.onstatechange = null;

    if (master) {
      const now = ctx.currentTime;
      try {
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
        master.gain.linearRampToValueAtTime(0.0001, now + 0.3);
      } catch {
        // 淡出失败时直接关闭即可
      }
    }
    window.setTimeout(() => {
      if (active) this.disposeActive(active);
      void ctx.close().catch(() => undefined);
    }, 360);
  }

  private ensureGraph(): AudioContext | null {
    if (this.ctx && this.ctx.state !== "closed" && this.master) return this.ctx;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);
      master.gain.linearRampToValueAtTime(
        Math.max(0.0001, AMBIENT_MASTER_GAIN * this.volume),
        ctx.currentTime + 1.2,
      );
      this.ctx = ctx;
      this.master = master;
      return ctx;
    } catch {
      return null;
    }
  }

  /** 按当前场景加载素材并搭出场景图；旧场景淡出后释放，加载期间的再次切换由 token 作废 */
  private buildScene(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;

    const token = (this.buildToken += 1);
    const previous = this.active;
    this.active = null;
    this.clearTimers();
    this.scheduled = false;
    if (previous) this.fadeOutScene(ctx, previous, SCENE_FADE_OUT);

    const sceneGain = ctx.createGain();
    sceneGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    sceneGain.connect(master);
    const entry: ActiveScene = {
      token,
      gain: sceneGain,
      disposers: [],
      groups: null,
    };
    this.active = entry;

    const recipe = SCENE_RECIPES[this.scene];
    const layerJobs = recipe.layers.map((layer) =>
      loadBuffer(ctx, layer.file).then(
        (buffer) => ({ layer, buffer }),
        () => null,
      ),
    );
    const shotDefs = recipe.oneShots ?? [];
    // 一次性音效：先按 files 顺序加载，followUp 的文件排在后面，便于切分
    const shotJobs = shotDefs.map((def) => {
      const followUp = def.followUp;
      return Promise.all([
        ...def.files.map((file, index) => loadShotBuffer(ctx, file, def.gains[index] ?? def.gains[0] ?? 0.8)),
        ...(followUp
          ? followUp.files.map((file, index) =>
              loadShotBuffer(ctx, file, followUp.gains[index] ?? followUp.gains[0] ?? 0.8),
            )
          : []),
      ]);
    });

    void Promise.all([Promise.all(layerJobs), Promise.all(shotJobs)]).then(([loadedLayers, loadedShots]) => {
      if (this.buildToken !== token || this.ctx !== ctx || this.active !== entry || !this.desired) return;

      const layers = loadedLayers.filter(
        (item): item is { layer: LoopLayerDef; buffer: AudioBuffer } => item !== null,
      );
      if (layers.length === 0) {
        // 素材全部失败（离线 / 解码失败）：用一层很轻的合成底噪兜底，不打断专注
        this.startFallbackLayer(ctx, entry);
      } else {
        for (const { layer, buffer } of layers) this.startLoopLayer(ctx, entry, layer, buffer);
      }

      const groups: ShotGroup[] = [];
      shotDefs.forEach((def, groupIndex) => {
        const loaded = loadedShots[groupIndex] ?? [];
        const shots = loaded
          .slice(0, def.files.length)
          .filter((shot): shot is ShotBuffer => shot !== null);
        if (shots.length === 0) return;
        const followUpLoaded = def.followUp ? loaded.slice(def.files.length) : [];
        const followUp = followUpLoaded.filter((shot): shot is ShotBuffer => shot !== null);
        groups.push({
          def,
          shots,
          followUp: def.followUp && followUp.length > 0 ? followUp : null,
          lastIndex: -1,
          lastFollowUpIndex: -1,
        });
      });
      if (groups.length > 0) entry.groups = groups;

      const now = ctx.currentTime;
      try {
        sceneGain.gain.cancelScheduledValues(now);
        sceneGain.gain.setValueAtTime(0.0001, now);
        sceneGain.gain.linearRampToValueAtTime(1, now + SCENE_FADE_IN);
      } catch {
        // 淡入失败时保持当前增益即可
      }
      if (ctx.state === "running" && !document.hidden) this.beginScheduling();
    });
  }

  private startLoopLayer(ctx: AudioContext, entry: ActiveScene, layer: LoopLayerDef, buffer: AudioBuffer): void {
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = 0;
      source.loopEnd = buffer.duration;
      const gain = ctx.createGain();
      gain.gain.value = layer.gain;
      source.connect(gain);
      entry.disposers.push(() => {
        stopSafely(source);
        disconnectSafely(source, gain);
        this.disconnectLayerOutput(gain);
      });
      this.connectLayerOutput(ctx, gain, entry.gain, layer.pan);
      source.start();
    } catch {
      // 单层创建失败时放弃这一层，其它层继续
    }
  }

  /** 按需给某一层加立体声位置；旧实现里称 createPannedOutput */
  private connectLayerOutput(ctx: AudioContext, gain: GainNode, destination: AudioNode, pan?: number): void {
    if (pan && typeof ctx.createStereoPanner === "function") {
      try {
        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        gain.connect(panner);
        panner.connect(destination);
        this.extraPanners.set(gain, panner);
        return;
      } catch {
        // 不支持声像时退回直连
      }
    }
    gain.connect(destination);
  }

  private disconnectLayerOutput(gain: GainNode): void {
    const panner = this.extraPanners.get(gain);
    if (panner) {
      this.extraPanners.delete(gain);
      disconnectSafely(panner);
    }
  }

  /** 由连接层输出创建的 panner 记录，用于释放 */
  private extraPanners = new WeakMap<GainNode, StereoPannerNode>();

  private startFallbackLayer(ctx: AudioContext, entry: ActiveScene): void {
    try {
      const source = ctx.createBufferSource();
      source.buffer = createLoopablePinkNoise(ctx, 6);
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 650;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.value = 0.16;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(entry.gain);
      entry.disposers.push(() => {
        stopSafely(source);
        disconnectSafely(source, filter, gain);
      });
      source.start();
    } catch {
      // 兜底也失败时保持静默
    }
  }

  private fadeOutScene(ctx: AudioContext, entry: ActiveScene, seconds: number): void {
    try {
      const now = ctx.currentTime;
      entry.gain.gain.cancelScheduledValues(now);
      entry.gain.gain.setValueAtTime(Math.max(entry.gain.gain.value, 0.0001), now);
      entry.gain.gain.linearRampToValueAtTime(0.0001, now + seconds);
    } catch {
      // 忽略
    }
    window.setTimeout(() => this.disposeActive(entry), (seconds + 0.15) * 1000);
  }

  private disposeActive(entry: ActiveScene): void {
    for (const dispose of entry.disposers) {
      try {
        dispose();
      } catch {
        // 忽略释放异常
      }
    }
    entry.disposers = [];
    entry.groups = null;
    disconnectSafely(entry.gain);
  }

  private beginScheduling(): void {
    if (!this.desired || this.scheduled) return;
    const ctx = this.ctx;
    const entry = this.active;
    if (!ctx || !entry || ctx.state !== "running" || document.hidden) return;
    if (entry.token !== this.buildToken || !entry.groups || entry.groups.length === 0) return;
    this.scheduled = true;
    for (const group of entry.groups) {
      const def = group.def;
      const delay = randomBetween(
        def.initialMinDelayMs ?? def.minDelayMs,
        def.initialMaxDelayMs ?? def.maxDelayMs,
      );
      this.scheduleGroup(group, delay);
    }
  }

  /** 为某一组短音效安排下一次触发；afterEnd 的组（写字声）等录音播完再计间隔 */
  private scheduleGroup(group: ShotGroup, delayMs: number): void {
    this.addTimer(() => {
      const played = this.playShotGroup(group);
      if (!played) return;
      const def = group.def;
      const gap = randomBetween(def.minDelayMs, def.maxDelayMs);
      this.scheduleGroup(group, def.afterEnd ? played.durationMs + gap : gap);
    }, Math.max(0, Math.round(delayMs)));
  }

  /** 播放某组里随机一条录音；若该组带 followUp，再延迟播放（例：喝水后放杯） */
  private playShotGroup(group: ShotGroup): { durationMs: number } | null {
    const ctx = this.ctx;
    const entry = this.active;
    if (!ctx || !entry || !entry.groups || !entry.groups.includes(group) || group.shots.length === 0) {
      return null;
    }
    const picked = this.pickShot(group.shots, group.lastIndex);
    group.lastIndex = picked.index;
    const played = this.playShot(ctx, entry, picked.shot, group.def.panRange);
    if (!played) return null;

    const followUp = group.def.followUp;
    if (followUp && group.followUp && group.followUp.length > 0) {
      const delay = randomBetween(followUp.minDelayMs, followUp.maxDelayMs);
      this.addTimer(
        () => {
          const following = this.pickShot(group.followUp!, group.lastFollowUpIndex);
          group.lastFollowUpIndex = following.index;
          this.playShot(ctx, entry, following.shot, followUp.panRange);
        },
        Math.max(0, Math.round(delay)),
      );
    }
    return played;
  }

  /** 随机取一条录音，条目多于一条时避免与上一次重复 */
  private pickShot(shots: ShotBuffer[], lastIndex: number): { shot: ShotBuffer; index: number } {
    let index = Math.floor(Math.random() * shots.length);
    if (shots.length > 1 && index === lastIndex) {
      index = (index + 1 + Math.floor(Math.random() * (shots.length - 1))) % shots.length;
    }
    return { shot: shots[index], index };
  }

  private playShot(
    ctx: AudioContext,
    entry: ActiveScene,
    shot: ShotBuffer,
    panRange = 0.35,
  ): { durationMs: number } | null {
    try {
      const start = ctx.currentTime + 0.04;
      const source = ctx.createBufferSource();
      source.buffer = shot.buffer;
      const rate = 0.94 + Math.random() * 0.12;
      source.playbackRate.value = rate;
      const gain = ctx.createGain();
      gain.gain.value = shot.gain * (0.85 + Math.random() * 0.3);
      source.connect(gain);
      let panner: StereoPannerNode | null = null;
      if (typeof ctx.createStereoPanner === "function") {
        panner = ctx.createStereoPanner();
        panner.pan.value = panRange > 0 ? (Math.random() * 2 - 1) * Math.min(1, panRange) : 0;
        gain.connect(panner);
        panner.connect(entry.gain);
      } else {
        gain.connect(entry.gain);
      }
      source.onended = () => disconnectSafely(source, gain, panner);
      source.start(start);
      return { durationMs: (shot.buffer.duration / rate) * 1000 };
    } catch {
      return null;
    }
  }

  private addTimer(fn: () => void, delayMs: number): void {
    if (typeof window === "undefined") return;
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      if (!this.desired || !this.ctx || this.ctx.state !== "running" || document.hidden) return;
      fn();
    }, delayMs);
    this.timers.add(id);
  }

  private clearTimers(): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
  }

  private bindVisibility(): void {
    if (this.visibilityBound || typeof document === "undefined") return;
    this.visibilityBound = true;
    document.addEventListener("visibilitychange", this.handleVisibility);
  }

  private unbindVisibility(): void {
    if (!this.visibilityBound || typeof document === "undefined") return;
    this.visibilityBound = false;
    document.removeEventListener("visibilitychange", this.handleVisibility);
  }

  private handleVisibility = (): void => {
    if (!this.desired) return;
    const ctx = this.ctx;
    if (!ctx) return;
    if (document.hidden) {
      this.clearTimers();
      this.scheduled = false;
      if (ctx.state === "running") void ctx.suspend().catch(() => undefined);
      return;
    }
    if (ctx.state === "running") {
      this.beginScheduling();
    } else {
      this.bindGestureUnlock();
      void ctx
        .resume()
        .then(() => {
          if (this.desired && this.ctx === ctx && ctx.state === "running" && !document.hidden) {
            this.beginScheduling();
          }
        })
        .catch(() => undefined);
    }
  };

  private bindGestureUnlock(): void {
    if (this.gestureUnlock || typeof window === "undefined") return;
    const unlock = () => {
      this.unbindGestureUnlock();
      const ctx = this.ctx;
      if (!this.desired || !ctx) return;
      void ctx
        .resume()
        .then(() => {
          if (this.desired && this.ctx === ctx && ctx.state === "running" && !document.hidden) {
            this.beginScheduling();
          }
        })
        .catch(() => {
          // 仍然被浏览器拦截时，下一次手势再试
          this.bindGestureUnlock();
        });
    };
    this.gestureUnlock = unlock;
    for (const eventName of GESTURE_EVENTS) {
      window.addEventListener(eventName, unlock, { capture: true, passive: true });
    }
  }

  private unbindGestureUnlock(): void {
    if (!this.gestureUnlock || typeof window === "undefined") return;
    const unlock = this.gestureUnlock;
    this.gestureUnlock = null;
    for (const eventName of GESTURE_EVENTS) {
      window.removeEventListener(eventName, unlock, { capture: true });
    }
  }
}

export const ambient = new AmbientService();
