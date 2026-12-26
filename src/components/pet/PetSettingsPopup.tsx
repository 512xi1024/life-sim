import { sound } from "../../services/soundService";
import { IDLE_OPTIONS, usePresenceStore } from "../../stores/usePresenceStore";
import { cx } from "../../utils/cx";

interface PetSettingsPopupProps {
  onClose: () => void;
}

/**
 * 桌宠设置小窗内容（外层 .pet-popup 卡片由 PetWidget 提供）。
 * 点击小女巫 / 召唤按钮弹出，在这里开关宠物、设置安静自检与提醒阈值。
 */
export function PetSettingsPopup({ onClose }: PetSettingsPopupProps) {
  const enabled = usePresenceStore((s) => s.enabled);
  const waitingMode = usePresenceStore((s) => s.waitingMode);
  const idleMinutes = usePresenceStore((s) => s.idleMinutes);

  return (
    <>
      <div className="petpop-head">
        <span className="petpop-title">🧙‍♀️ 小女巫陪伴</span>
        <button type="button" className="petpop-close" aria-label="关闭设置" onClick={onClose}>
          ✕
        </button>
      </div>

      <div className="petpop-row">
        <div className="petpop-copy">
          <p className="petpop-name">开启桌面宠物</p>
          <p className="petpop-desc">开启后，小女巫会浮在左下角陪着你，换页面也在。</p>
        </div>
        <button
          type="button"
          className={cx("petp-switch", enabled && "is-on")}
          aria-label="开启桌面宠物"
          aria-pressed={enabled}
          onClick={() => {
            usePresenceStore.getState().setEnabled(!enabled);
            sound.play("toggle");
          }}
        />
      </div>

      <div className="petpop-row">
        <div className="petpop-copy">
          <p className="petpop-name">安静陪伴 · 自检</p>
          <p className="petpop-desc">刷课、跑代码、看视频时，小女巫会安静等待，不提醒。</p>
        </div>
        <button
          type="button"
          className={cx("petp-switch", waitingMode && "is-on")}
          aria-label="安静陪伴自检"
          aria-pressed={waitingMode}
          onClick={() => {
            usePresenceStore.getState().setWaitingMode(!waitingMode);
            sound.play("toggle");
          }}
        />
      </div>

      <div className="petpop-block">
        <div className="petpop-copy">
          <p className="petpop-name">闲置提醒阈值</p>
          <p className="petpop-desc">这么久没互动，小女巫会轻轻提醒你。</p>
        </div>
        <div className="pet-panel-opts" role="group" aria-label="闲置提醒阈值">
          {IDLE_OPTIONS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              className={cx("petp-option", idleMinutes === minutes && "is-active")}
              aria-pressed={idleMinutes === minutes}
              onClick={() => {
                usePresenceStore.getState().setIdleMinutes(minutes);
                sound.play("click");
              }}
            >
              {minutes} 分钟
            </button>
          ))}
        </div>
      </div>

      <p className="petpop-info">
        小女巫在所有页面都会陪着你。页面隐藏或专注时她会安静等待；点提醒气泡即可关闭。
      </p>
    </>
  );
}