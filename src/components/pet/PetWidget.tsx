import { useEffect, useRef, useState } from "react";
import { WITCH_SPRITE } from "../../assets/witchSprite";
import { sound } from "../../services/soundService";
import { usePresenceStore } from "../../stores/usePresenceStore";
import { cx } from "../../utils/cx";
import { PetSettingsPopup } from "./PetSettingsPopup";

/** 视为「用户活动」的事件（任意指针/键盘/滚轮/触摸） */
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
/** 状态评估节拍 */
const TICK_MS = 15_000;
/** 召唤成功的气泡反馈时长 */
const WELCOME_MS = 5000;

const PHASE_LABELS: Record<string, string> = {
  waiting: "陪伴中",
  active: "精神满满",
  restless: "有点无聊",
  nagging: "想提醒你",
};

/**
 * 桌面宠物 · 小女巫：全局浮层，停在小屋左下角的虚拟伙伴。
 *
 * - 默认关闭；开启后才出现（关闭时显示一个小小「召唤」按钮）。
 * - 全局常驻：换页面也在，浮在最上面（fixed 浮层）。
 * - 点击小女巫弹出设置小窗；活动监听 + 15s 评估节拍驱动状态。
 * - 状态用贴图微动画 + 气泡表现，不用 UI 卡片。
 */
export function PetWidget() {
  const enabled = usePresenceStore((s) => s.enabled);
  const phase = usePresenceStore((s) => s.phase);
  const nagMessage = usePresenceStore((s) => s.nagMessage);
  const waitingMode = usePresenceStore((s) => s.waitingMode);

  const [popupOpen, setPopupOpen] = useState(false);
  const [welcome, setWelcome] = useState<string | null>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const petRef = useRef<HTMLButtonElement>(null);
  const prevEnabled = useRef(enabled);

  // 活动监听 + 评估节拍（全局：换页面也陪着你）
  useEffect(() => {
    const mark = () => usePresenceStore.getState().markActivity();
    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, mark, { passive: true });
    }
    const onVisibility = () => {
      if (document.visibilityState === "visible") mark();
      usePresenceStore.getState().tick();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => usePresenceStore.getState().tick(), TICK_MS);
    return () => {
      for (const event of ACTIVITY_EVENTS) window.removeEventListener(event, mark);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, []);

  // 开启反馈：小女巫被召唤出来时，给一句「出现啦」气泡 + 音效
  useEffect(() => {
    const was = prevEnabled.current;
    prevEnabled.current = enabled;
    if (!was && enabled) {
      setWelcome("小女巫来啦！我会一直陪着你 ✨");
      sound.play("open");
      const t = window.setTimeout(() => setWelcome(null), WELCOME_MS);
      return () => window.clearTimeout(t);
    }
  }, [enabled]);

  // 点击小窗外部关闭（点小女巫本身是开关，不算外部）
  useEffect(() => {
    if (!popupOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popupRef.current?.contains(target)) return;
      if (petRef.current?.contains(target)) return;
      setPopupOpen(false);
    };
    // 延后绑定，避免打开它的那一次点击立刻把它关掉
    const t = window.setTimeout(() => document.addEventListener("mousedown", onDown), 0);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("mousedown", onDown);
    };
  }, [popupOpen]);

  const bubble = !enabled
    ? null
    : (welcome ??
      (phase === "nagging" && nagMessage
        ? nagMessage
        : phase === "waiting"
          ? "等结果模式：我我会乖乖的......不会打扰你的啦！ ✨"
          : null));

  return (
    <div className={cx("pet-widget", `pet-phase-${enabled ? phase : "off"}`)}>
      {popupOpen && (
        <div className="pet-popup" ref={popupRef}>
          <PetSettingsPopup onClose={() => setPopupOpen(false)} />
        </div>
      )}
      {bubble && (
        <div
          className="pet-bubble"
          role="status"
          onClick={() => usePresenceStore.getState().dismissNag()}
        >
          {bubble}
        </div>
      )}
      {enabled ? (
        <button
          ref={petRef}
          type="button"
          className="pet-body"
          onClick={() => {
            sound.play("open");
            setPopupOpen((v) => !v);
          }}
          aria-label={`桌面伙伴（${PHASE_LABELS[phase] ?? "在看着你"}），点击打开陪伴设置`}
          title="小女巫陪伴"
        >
          <img src={WITCH_SPRITE} alt="" draggable={false} />
          {waitingMode && (
            <span className="pet-badge" aria-hidden>
              💤
            </span>
          )}
        </button>
      ) : (
        <button
          ref={petRef}
          type="button"
          className="pet-summon"
          onClick={() => {
            sound.play("click");
            setPopupOpen(true);
          }}
          aria-label="召唤桌面伙伴"
        >
          <span className="pet-summon-icon" aria-hidden>
            🧙‍♀️
          </span>
          召唤
        </button>
      )}
    </div>
  );
}