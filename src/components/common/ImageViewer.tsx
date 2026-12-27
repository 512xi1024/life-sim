import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { isTopTrap, useFocusTrap } from "../../hooks/useFocusTrap";
import { FileImage } from "./FileImage";

interface ImageViewerProps {
  fileIds: string[];
  index: number | null;
  onClose: () => void;
  onIndexChange?: (index: number) => void;
}

/** 全屏图片预览：左右切换、键盘方向键 / Esc、触屏按钮 */
export function ImageViewer({ fileIds, index, onClose, onIndexChange }: ImageViewerProps) {
  const open = index !== null && index >= 0 && index < fileIds.length;
  const viewerRef = useFocusTrap<HTMLDivElement>(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (!isTopTrap(viewerRef.current)) return;
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft" && onIndexChange && index! > 0) onIndexChange(index! - 1);
      if (event.key === "ArrowRight" && onIndexChange && index! < fileIds.length - 1) {
        onIndexChange(index! + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, index, fileIds.length, onClose, onIndexChange, viewerRef]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={viewerRef}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(38,28,20,0.88)] p-3 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-label="图片预览"
          onClick={onClose}
        >
          <button
            type="button"
            className="icon-btn absolute right-3 top-3 z-10 !text-cream hover:!bg-white/15"
            onClick={onClose}
            aria-label="关闭预览"
          >
            <X size={24} />
          </button>
          {index !== null && index > 0 && onIndexChange && (
            <button
              type="button"
              className="icon-btn absolute left-2 top-1/2 z-10 -translate-y-1/2 !h-12 !w-12 !text-cream bg-black/25 hover:!bg-white/15"
              onClick={(event) => {
                event.stopPropagation();
                onIndexChange(index - 1);
              }}
              aria-label="上一张"
            >
              <ChevronLeft size={26} />
            </button>
          )}
          {index !== null && index < fileIds.length - 1 && onIndexChange && (
            <button
              type="button"
              className="icon-btn absolute right-2 top-1/2 z-10 -translate-y-1/2 !h-12 !w-12 !text-cream bg-black/25 hover:!bg-white/15"
              onClick={(event) => {
                event.stopPropagation();
                onIndexChange(index + 1);
              }}
              aria-label="下一张"
            >
              <ChevronRight size={26} />
            </button>
          )}
          <motion.div
            key={fileIds[index ?? 0]}
            className="flex max-h-full max-w-full items-center justify-center"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.2 }}
            onClick={(event) => event.stopPropagation()}
          >
            <FileImage
              fileId={fileIds[index ?? 0]}
              alt="生活瞬间图片"
              className="max-h-[calc(100dvh-100px)] max-w-[calc(100vw-100px)] rounded-2xl object-contain shadow-2xl"
            />
          </motion.div>
          {fileIds.length > 1 && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/35 px-3 py-1 text-[12px] text-cream">
              {(index ?? 0) + 1} / {fileIds.length}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
