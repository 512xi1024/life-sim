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
        {/* 页面分包加载的整屏转场由 AppShell 里的 RouteLoadingOverlay 统一负责（避免双重转场、打乱两张图的轮换） */}
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </main>
      <PetWidget />
    </div>
  );
}
