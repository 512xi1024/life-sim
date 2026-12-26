import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { PetWidget } from "../pet/PetWidget";
import { Navigation } from "./Navigation";

/**
 * 全局布局：旧版页面使用左侧 / 底部导航 + 内容区；
 * 首页与 Figma 新主题页面是全屏游戏化页面，自带顶栏和返回按钮，隐藏旧导航。
 * 桌面宠物（小女巫）是全局浮层：开启后换页面也常驻左下角。
 */
const IMMERSIVE_ROUTES = new Set([
  "/",
  "/dressup",
  "/study",
  "/daily",
  "/projects",
  "/moments",
  "/collection",
]);

export function AppLayout() {
  const { pathname } = useLocation();
  const immersive = IMMERSIVE_ROUTES.has(pathname);

  return (
    <div className={`app-shell${immersive ? " is-immersive" : ""}`}>
      {!immersive && <Navigation />}
      <main className="app-main">
        <Suspense
          fallback={
            <div className="flex min-h-[60dvh] items-center justify-center" role="status">
              <span className="flex items-center gap-2 text-[13px] text-ink-soft">
                <span
                  className="h-4 w-4 animate-spin rounded-full border-2 border-sage/40 border-t-forest"
                  aria-hidden
                />
                正在打开这一页…
              </span>
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      <PetWidget />
    </div>
  );
}
