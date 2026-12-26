/**
 * 游戏音效：全部用 Web Audio 实时合成，不依赖任何音频文件。
 *
 * - 浏览器要求首次发声必须发生在用户手势之后，所以在第一次 play() 时才创建 AudioContext。
 * - 没有 Web Audio 的环境（极旧浏览器、隐私模式）静默降级，不抛错。
 * - 开关由设置页控制（默认开启），通过 sound.setEnabled() 同步。
 */

export type SfxName = "click" | "open" | "toggle" | "complete" | "place" | "unlock" | "petAlert";

interface ToneStep {
  /** 起始频率（Hz） */
  freq: number;
  /** 结束频率（Hz），缺省表示不滑音 */
  to?: number;
  /** 相对触发时刻的延迟（秒） */
  delay?: number;
  /** 时长（秒） */
  duration?: number;
  type?: OscillatorType;
  gain?: number;
}

const SOUNDS: Record<SfxName, ToneStep[]> = {
  // 轻点：短促的木质「嗒」
  click: [{ freq: 660, to: 520, duration: 0.06, type: "triangle", gain: 0.07 }],
  // 打开家具/弹窗：上行两音
  open: [
    { freq: 440, duration: 0.08, type: "triangle", gain: 0.07 },
    { freq: 660, delay: 0.07, duration: 0.1, type: "triangle", gain: 0.07 },
  ],
  // 撤销/收起：下行一音
  toggle: [{ freq: 420, to: 300, duration: 0.11, type: "sine", gain: 0.07 }],
  // 完成任务：明亮的上行三和弦
  complete: [
    { freq: 523.25, duration: 0.1, type: "triangle", gain: 0.08 },
    { freq: 659.25, delay: 0.08, duration: 0.1, type: "triangle", gain: 0.08 },
    { freq: 783.99, delay: 0.16, duration: 0.2, type: "triangle", gain: 0.09 },
  ],
  // 摆放收藏品：低沉的「咚」+ 一声清脆的尾音
  place: [
    { freq: 190, to: 95, duration: 0.16, type: "sine", gain: 0.14 },
    { freq: 880, delay: 0.05, duration: 0.09, type: "triangle", gain: 0.05 },
  ],
  // 解锁收藏品：四音琶音 + 高音闪烁
  unlock: [
    { freq: 523.25, duration: 0.12, type: "triangle", gain: 0.08 },
    { freq: 659.25, delay: 0.1, duration: 0.12, type: "triangle", gain: 0.08 },
    { freq: 783.99, delay: 0.2, duration: 0.12, type: "triangle", gain: 0.08 },
    { freq: 1046.5, delay: 0.3, duration: 0.34, type: "triangle", gain: 0.09 },
    { freq: 1567.98, delay: 0.42, duration: 0.28, type: "sine", gain: 0.04 },
  ],
  // 桌面宠物提醒：柔和的双音「叮-咚」，正弦波低增益，不刺耳
  petAlert: [
    { freq: 783.99, duration: 0.13, type: "sine", gain: 0.06 },
    { freq: 587.33, delay: 0.15, duration: 0.2, type: "sine", gain: 0.06 },
  ],
};

let context: AudioContext | null = null;
let enabled = true;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!context) {
    try {
      context = new Ctor();
    } catch {
      return null;
    }
  }
  if (context.state === "suspended") {
    void context.resume().catch(() => undefined);
  }
  return context;
}

function playTone(ac: AudioContext, step: ToneStep): void {
  const start = ac.currentTime + (step.delay ?? 0);
  const duration = step.duration ?? 0.12;
  const osc = ac.createOscillator();
  const gain = ac.createGain();

  osc.type = step.type ?? "triangle";
  osc.frequency.setValueAtTime(step.freq, start);
  if (step.to) osc.frequency.exponentialRampToValueAtTime(step.to, start + duration);

  const peak = step.gain ?? 0.07;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export const sound = {
  setEnabled(value: boolean): void {
    enabled = value;
  },
  isEnabled(): boolean {
    return enabled;
  },
  /** 播放一个音效；未开启、未支持或被浏览器拦截时静默返回 */
  play(name: SfxName): void {
    if (!enabled) return;
    const ac = getContext();
    if (!ac) return;
    try {
      for (const step of SOUNDS[name]) playTone(ac, step);
    } catch {
      /* 音效失败不应影响业务操作 */
    }
  },
};
