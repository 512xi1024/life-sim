import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { describeRule } from "../../domain/unlockText";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { sound } from "../../services/soundService";
import { useUIStore } from "../../stores/useUIStore";
import { Button } from "../common/Button";

/** 收藏解锁反馈：由 UnlockService 事件驱动，一次展示一件，不阻塞业务写入 */
export function UnlockOverlay() {
  const queue = useUIStore((s) => s.unlockQueue);
  const shift = useUIStore((s) => s.shiftUnlocked);
  const navigate = useNavigate();
  const current = queue[0];
  const trapRef = useFocusTrap<HTMLDivElement>(current != null);

  useEffect(() => {
    if (current) sound.play("unlock");
  }, [current]);

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          ref={trapRef}
          className="unlock-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="获得新的收藏品"
        >
          <motion.div
            className="relative w-full max-w-[440px] overflow-hidden rounded-[28px] border border-white/40 bg-cream p-5 shadow-[0_24px_60px_rgba(40,30,22,0.4)]"
            initial={{ opacity: 0, y: 26, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
          >
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-terracotta/25 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-12 -left-10 h-40 w-40 rounded-full bg-sage/30 blur-2xl" />

            <div className="relative flex items-center gap-1.5 text-[12px] font-semibold tracking-[0.18em] text-terracotta-deep">
              <Sparkles size={15} aria-hidden />
              新收藏品已入库
            </div>

            <div className="relative mt-3 flex flex-col items-center text-center sm:flex-row sm:items-center sm:text-left sm:gap-4">
              <div className="relative shrink-0">
                <motion.div
                  className="absolute inset-0 rounded-[28px] bg-terracotta/25 blur-md"
                  animate={{ scale: [0.9, 1.08, 0.9], opacity: [0.5, 0.9, 0.5] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                />
                <motion.img
                  src={current.template.imageUrl}
                  alt={current.template.name}
                  className="relative h-[132px] w-[132px] rounded-[26px] object-contain drop-shadow-[0_8px_14px_rgba(101,87,77,0.25)]"
                  initial={{ scale: 0.4, rotate: -12, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.08 }}
                  draggable={false}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="mt-3 text-[11.5px] font-medium text-ink-soft sm:mt-0">
                  {current.template.rarity ?? "纪念"} · 已获得 {current.progress}/{current.target}
                </div>
                <h2 className="mt-0.5 font-serif text-[24px] leading-tight text-ink">
                  {current.template.name}
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-soft">
                  {current.template.description}
                </p>
                <p className="mt-2 inline-flex rounded-full bg-paper-deep/80 px-2.5 py-1 text-[12px] text-ink">
                  达成条件：{describeRule(current.rule)}
                </p>
              </div>
            </div>

            <div className="relative mt-5 flex items-center gap-2">
              <Button variant="ghost" className="flex-1" onClick={shift}>
                {queue.length > 1 ? `继续（还有 ${queue.length - 1} 件）` : "收下，继续生活"}
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => {
                  const templateId = current.template.id;
                  shift();
                  navigate(`/collection/${templateId}`);
                }}
              >
                摆进房间
                <ArrowRight size={16} aria-hidden />
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
