import { X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { sound } from "../../services/soundService";
import { cx } from "../../utils/cx";

interface GamePageProps {
  tone: string;
  icon?: string;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  paperClassName?: string;
  bodyClassName?: string;
  onClose?: () => void;
}

/**
 * 拍一拍「奶油纸页」主题页壳：柔和背景 + 白格纹 + 1380 宽的纸页。
 * 标题、图标、副标题、右上操作与关闭按钮都按 Figma 新稿统一排布。
 */
export function GamePage({
  tone,
  icon,
  title,
  subtitle,
  actions,
  children,
  className,
  paperClassName,
  bodyClassName,
  onClose,
}: GamePageProps) {
  const navigate = useNavigate();
  return (
    <div
      className={cx("qp-shell", className)}
      style={{ "--qp-bg": tone } as CSSProperties}
    >
      <div className={cx("qp-paper", paperClassName)}>
        <header className="qp-head">
          {icon ? <img className="qp-head-icon" src={icon} alt="" draggable={false} /> : null}
          <h1 className="qp-title">{title}</h1>
          {subtitle ? <div className="qp-subtitle">{subtitle}</div> : null}
          <div className="qp-head-actions">
            {actions}
            <button
              type="button"
              className="qp-close"
              aria-label="回到我的小屋"
              onClick={() => {
                sound.play("click");
                if (onClose) onClose();
                else navigate("/");
              }}
            >
              <X size={26} strokeWidth={2.6} aria-hidden />
            </button>
          </div>
        </header>
        <div className={cx("qp-body", bodyClassName)}>{children}</div>
      </div>
    </div>
  );
}
