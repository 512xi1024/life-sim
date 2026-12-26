/**
 * 主界面白噪音：用 Web Audio 实时合成「鸟鸣 + 虫鸣 + 风过林梢」。
 *
 * 设计取舍：
 * - 不依赖任何音频文件（不增加首屏网络请求与版权素材风险）。
 * - 浏览器要求用户手势后才能发声：首次需要点击/按键时自动解锁 AudioContext。
 * - 白噪音与操作音效（soundService）互相独立，可分别开关。
 * - 页面隐藏时暂停并停止排程，回到页面后继续，避免切走标签后还在响。
 */

const AMBIENT_MASTER_GAIN = 0.9;

type NoiseColor = "white" | "pink";

const GESTURE_EVENTS: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "touchstart", "wheel"];

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as typeof window & { webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** 生成首尾可无缝循环的噪声缓冲；pink 用 Kellet 近似做低频风声底噪 */
function createLoopableNoise(ctx: AudioContext, seconds: number, color: NoiseColor): AudioBuffer {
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
    if (color === "white") {
      raw[i] = white;
    } else {
      // Kellet 粉噪近似：各频段衰减系数不同，避免直流漂移
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      raw[i] = pink * 0.11;
    }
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

function connectLfo(ctx: AudioContext, target: AudioParam, frequency: number, depth: number): void {
  const lfo = ctx.createOscillator();
  const depthGain = ctx.createGain();
  lfo.type = "sine";
  lfo.frequency.value = frequency;
  depthGain.gain.value = depth;
  lfo.connect(depthGain);
  depthGain.connect(target);
  lfo.start();
}

function createPannedOutput(ctx: AudioContext, destination: AudioNode, pan: number): AudioNode {
  if (typeof ctx.createStereoPanner !== "function") return destination;
  const panner = ctx.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, pan));
  panner.connect(destination);
  return panner;
}

function playChirp(
  ctx: AudioContext,
  output: AudioNode,
  start: number,
  from: number,
  to: number,
  duration: number,
  peak: number,
  type: OscillatorType,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, to), start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + Math.min(0.016, duration * 0.35));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(output);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

/** 一声鸟叫：几种短小动机随机拼接，音高和左右声道都带随机性 */
function playBirdCall(ctx: AudioContext, destination: AudioNode, start: number): void {
  const output = createPannedOutput(ctx, destination, Math.random() * 1.4 - 0.7);
  const base = 1700 + Math.random() * 1400;
  const style = Math.floor(Math.random() * 4);

  if (style === 0) {
    // 两音口哨：上扬后回落
    playChirp(ctx, output, start, base, base * 1.35, 0.12, 0.055, "sine");
    playChirp(ctx, output, start + 0.17, base * 1.15, base * 0.95, 0.15, 0.048, "sine");
  } else if (style === 1) {
    // 颤音：一串短促的下行啾啾
    for (let i = 0; i < 5; i += 1) {
      const t = start + i * 0.06;
      playChirp(ctx, output, t, base * (1.15 - i * 0.04), base * (1.5 - i * 0.04), 0.04, 0.03, "sine");
    }
  } else if (style === 2) {
    // 长鸣 + 短尾音
    playChirp(ctx, output, start, base * 1.3, base * 1.75, 0.16, 0.045, "triangle");
    playChirp(ctx, output, start + 0.22, base * 1.2, base * 0.9, 0.18, 0.038, "sine");
  } else {
    // 四连音：像在打招呼
    for (let i = 0; i < 4; i += 1) {
      const t = start + i * 0.055;
      playChirp(ctx, output, t, base * 1.5, base * 1.25, 0.032, 0.028, "triangle");
    }
  }
}

/** 一声虫鸣：高频短脉冲成串，低增益，避免刺耳 */
function playCricketCall(ctx: AudioContext, destination: AudioNode, start: number): void {
  const output = createPannedOutput(ctx, destination, Math.random() * 1.6 - 0.8);
  const base = 3700 + Math.random() * 1500;
  const chirps = 2 + Math.floor(Math.random() * 3);

  for (let c = 0; c < chirps; c += 1) {
    const chirpStart = start + c * (0.35 + Math.random() * 0.12);
    const pulses = 3 + Math.floor(Math.random() * 2);
    for (let p = 0; p < pulses; p += 1) {
      const t = chirpStart + p * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(base + p * 20, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.018, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);
      osc.connect(gain);
      gain.connect(output);
      osc.start(t);
      osc.stop(t + 0.03);
    }
  }
}

class AmbientService {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private desired = false;
  private scheduled = false;
  private timers = new Set<number>();
  private gestureUnlock: (() => void) | null = null;
  private visibilityBound = false;

  isSupported(): boolean {
    return getAudioContextCtor() !== null;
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
      if (ctx.state === "running" && !document.hidden) this.beginScheduling();
      if (ctx.state === "suspended" && !document.hidden) this.bindGestureUnlock();
    };
    ctx.onstatechange = handleStateChange;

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
    this.clearTimers();
    this.unbindGestureUnlock();
    this.unbindVisibility();

    const ctx = this.ctx;
    const master = this.master;
    this.ctx = null;
    this.master = null;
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
      master.gain.linearRampToValueAtTime(AMBIENT_MASTER_GAIN, ctx.currentTime + 1.2);
      this.ctx = ctx;
      this.master = master;
      this.buildWind(ctx, master);
      return ctx;
    } catch {
      return null;
    }
  }

  /** 风声 + 树叶沙沙声：噪声缓冲 + 慢速 LFO 调制 */
  private buildWind(ctx: AudioContext, master: GainNode): void {
    const wind = ctx.createBufferSource();
    wind.buffer = createLoopableNoise(ctx, 7, "pink");
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "lowpass";
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.7;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.5;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    wind.start();
    connectLfo(ctx, windFilter.frequency, 0.06, 160);
    connectLfo(ctx, windGain.gain, 0.045, 0.14);

    const leaves = ctx.createBufferSource();
    leaves.buffer = createLoopableNoise(ctx, 5, "white");
    leaves.loop = true;
    const high = ctx.createBiquadFilter();
    high.type = "highpass";
    high.frequency.value = 650;
    high.Q.value = 0.5;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1700;
    band.Q.value = 0.65;
    const leafGain = ctx.createGain();
    leafGain.gain.value = 0.12;
    leaves.connect(high);
    high.connect(band);
    band.connect(leafGain);
    leafGain.connect(master);
    leaves.start();
    connectLfo(ctx, band.frequency, 0.09, 420);
    connectLfo(ctx, leafGain.gain, 0.07, 0.035);
    connectLfo(ctx, leafGain.gain, 0.31, 0.012);
  }

  private beginScheduling(): void {
    if (!this.desired || this.scheduled) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running" || document.hidden) return;
    this.scheduled = true;
    this.scheduleBird(400 + Math.random() * 1600);
    this.scheduleCricket(500 + Math.random() * 2000);
  }

  private scheduleBird(delayMs: number): void {
    this.addTimer(() => {
      const ctx = this.ctx;
      const master = this.master;
      if (!ctx || !master) return;
      try {
        playBirdCall(ctx, master, ctx.currentTime + 0.04);
      } catch {
        // 单次合成失败不影响后续排程
      }
      this.scheduleBird(2200 + Math.random() * 4200);
    }, delayMs);
  }

  private scheduleCricket(delayMs: number): void {
    this.addTimer(() => {
      const ctx = this.ctx;
      const master = this.master;
      if (!ctx || !master) return;
      try {
        playCricketCall(ctx, master, ctx.currentTime + 0.04);
      } catch {
        // 单次合成失败不影响后续排程
      }
      this.scheduleCricket(2600 + Math.random() * 4600);
    }, delayMs);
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
