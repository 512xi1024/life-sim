import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useUIStore, type ToastItem } from "../../stores/useUIStore";

const STYLES: Record<ToastItem["kind"], string> = {
  success: "bg-forest text-white",
  error: "bg-[#a9533f] text-white",
  info: "bg-ink text-cream",
};

const ICONS: Record<ToastItem["kind"], typeof Info> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

function ToastCard({ item }: { item: ToastItem }) {
  const dismiss = useUIStore((s) => s.dismissToast);
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(item.id), item.kind === "error" ? 4200 : 2800);
    return () => window.clearTimeout(timer);
  }, [item.id, item.kind, dismiss]);

  const Icon = ICONS[item.kind];
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
      role={item.kind === "error" ? "alert" : "status"}
      data-kind={item.kind}
      className={`cozy-toast pointer-events-auto flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-[13.5px] font-medium shadow-[0_10px_28px_rgba(60,47,38,0.28)] max-w-[min(92vw,440px)] ${STYLES[item.kind]}`}
    >
      <Icon size={17} className="shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{item.message}</span>
      <button
        type="button"
        className="ml-1 -mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full opacity-80 hover:opacity-100"
        onClick={() => dismiss(item.id)}
        aria-label="关闭提示"
      >
        <X size={15} />
      </button>
    </motion.div>
  );
}

export function ToastViewport() {
  const toasts = useUIStore((s) => s.toasts);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="pointer-events-none fixed left-1/2 top-3 z-[100] flex w-full -translate-x-1/2 flex-col items-center gap-2 px-3">
      <AnimatePresence initial={false}>
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} />
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
