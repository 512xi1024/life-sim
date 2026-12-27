import { useState } from "react";

/** 两张加载转场插画轮流出现（模块级游标，保证连续切页时不会总是同一张） */
export const LOADING_IMAGES = ["/ui/brand/loading-1.webp", "/ui/brand/loading-2.webp"] as const;
let loadingCursor = 0;

/**
 * 加载转场：页面切换（懒加载）或启动初始化需要等待时，用整屏插画 + 「加载中......」占位。
 * 文字固定在画面中间偏下位置（见 styles/splash.css）。
 */
export function LoadingTransition({ className }: { className?: string }) {
  const [src] = useState(() => {
    const picked = LOADING_IMAGES[loadingCursor % LOADING_IMAGES.length];
    loadingCursor += 1;
    return picked;
  });

  return (
    <div className={className ? `wei-loading ${className}` : "wei-loading"} role="status" aria-live="polite">
      <img className="wei-loading__img" src={src} alt="" draggable={false} />
      <span className="wei-loading__shade" aria-hidden="true" />
      <span className="wei-loading__text">加载中......</span>
    </div>
  );
}
