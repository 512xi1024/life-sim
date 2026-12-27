import { useEffect } from "react";
import { motion } from "framer-motion";
import { APP_NAME } from "../../config";
import { LOADING_IMAGES } from "./LoadingTransition";

/**
 * 开屏：全屏插画 + 「点击进入」。
 * 每次重新打开应用（刷新 / 重新进入）出现一次；点击任意位置进入，
 * 首次进入时再由 OnboardingStory 接上开场引导。
 */
export function SplashScreen({ onEnter }: { onEnter: () => void }) {
  // 开屏停留期间顺手把两张转场插画预加载进浏览器缓存，切页时「加载中......」能立刻看到图
  useEffect(() => {
    for (const src of LOADING_IMAGES) {
      const img = new Image();
      img.src = src;
    }
  }, []);

  return (
    <motion.button
      type="button"
      className="wei-splash"
      onClick={onEnter}
      aria-label={`${APP_NAME}，点击进入`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.42, ease: "easeOut" } }}
      transition={{ duration: 0.32, ease: "easeOut" }}
    >
      <img className="wei-splash__img" src="/ui/brand/splash.webp" alt="" draggable={false} />
      <span className="wei-splash__shade" aria-hidden="true" />
      <span className="wei-splash__brand" aria-hidden="true">
        {APP_NAME}
      </span>
      <span className="wei-splash__enter">点击进入</span>
    </motion.button>
  );
}
