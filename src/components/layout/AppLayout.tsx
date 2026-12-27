import { Suspense } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { PetWidget } from "../pet/PetWidget";

/**
 * 全局布局：所有页面都是全屏游戏化纸页（自带顶栏和返回/关闭按钮），
 * 统一隐藏旧版左侧 / 底部导航；页面间跳转由首页侧栏菜单 + 各页返回按钮承担。
 * 桌面宠物（小女巫）是全局浮层：开启后换页面也常驻左下角，
 * 但在自习室里会盖住「我的同窗」面板，故隐藏。
 */
export function AppLayout() {
  const { pathname } = useLocation();
  const hidePet = pathname.startsWith("/study");
  return (
    <div className={hidePet ? "app-shell is-immersive no-pet-float" : "app-shell is-immersive"}>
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
