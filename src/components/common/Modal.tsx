import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { isTopTrap, useFocusTrap } from "../../hooks/useFocusTrap";
import { cx } from "../../utils/cx";

const SIZES = {
  sm: "max-w-[380px]",
  md: "max-w-[540px]",
  lg: "max-w-[760px]",
  xl: "max-w-[960px]",
} as const;

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof SIZES;
  className?: string;
}

/** 通用弹窗：手机横屏下高度自适应（100dvh - 24px），内容区独立滚动 */
export function Modal({ open, onClose, title, subtitle, children, footer, size = "md", className }: ModalProps) {
  const dialogRef = useFocusTrap<HTMLDivElement>(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isTopTrap(dialogRef.current)) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, dialogRef]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div
            className="absolute inset-0 bg-[rgba(60,47,38,0.42)] backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden
          />
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === "string" ? title : "弹窗"}
            className={cx(
              "cozy-modal relative z-10 w-full flex flex-col rounded-[24px] bg-cream shadow-[0_18px_50px_rgba(60,47,38,0.28)] border border-ink/10 max-h-[calc(100dvh-20px)] overflow-hidden",
              SIZES[size],
              className,
            )}
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          >
            <div className="flex items-start gap-2 px-4 pt-4 pb-2 sm:px-5">
              <div className="min-w-0 flex-1">
                {title && <h2 className="text-[18px] leading-tight text-ink">{title}</h2>}
                {subtitle && <p className="text-[12.5px] text-ink-soft mt-1">{subtitle}</p>}
              </div>
              <button
                type="button"
                className="icon-btn -mr-1.5 -mt-1.5 shrink-0"
                onClick={onClose}
                aria-label="关闭"
              >
                <X size={20} />
              </button>
            </div>
            <div className="scroll-area flex-1 min-h-0 px-4 pb-4 sm:px-5">{children}</div>
            {footer && (
              <div className="flex items-center justify-end gap-2 px-4 py-3 sm:px-5 border-t border-ink/10 bg-paper/40">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
