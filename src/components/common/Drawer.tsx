import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { isTopTrap, useFocusTrap } from "../../hooks/useFocusTrap";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/** 侧边抽屉：从右侧滑入，窄屏占满宽度 */
export function Drawer({ open, onClose, title, subtitle, children, footer }: DrawerProps) {
  const drawerRef = useFocusTrap<HTMLElement>(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isTopTrap(drawerRef.current)) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, drawerRef]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div
            className="absolute inset-0 bg-[rgba(60,47,38,0.4)] backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden
          />
          <motion.aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === "string" ? title : "侧边抽屉"}
            className="absolute right-0 top-0 h-full w-full max-w-[440px] bg-cream shadow-[-12px_0_40px_rgba(60,47,38,0.22)] flex flex-col border-l border-ink/10"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 36 }}
          >
            <div className="flex items-start gap-2 px-4 pt-4 pb-3 border-b border-ink/10">
              <div className="min-w-0 flex-1">
                {title && <h2 className="text-[18px] leading-tight text-ink">{title}</h2>}
                {subtitle && <p className="text-[12.5px] text-ink-soft mt-1">{subtitle}</p>}
              </div>
              <button type="button" className="icon-btn -mr-1.5 -mt-1.5 shrink-0" onClick={onClose} aria-label="关闭">
                <X size={20} />
              </button>
            </div>
            <div className="scroll-area flex-1 min-h-0 px-4 py-4">{children}</div>
            {footer && (
              <div className="px-4 py-3 border-t border-ink/10 bg-paper/40 flex justify-end gap-2">{footer}</div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
