import { lazy, useSyncExternalStore, type ComponentType } from "react";
import { LoadingTransition } from "./LoadingTransition";

type PageComponent = ComponentType<Record<string, never>>;

/** 正在加载（尚未解析）的懒加载页面数量 */
let pendingLoads = 0;
const listeners = new Set<() => void>();
const notify = () => {
  // 懒加载触发发生在渲染阶段，推迟到微任务再通知订阅者，避免"渲染中更新另一个组件"的告警
  queueMicrotask(() => {
    for (const fn of listeners) fn();
  });
};

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function getSnapshot(): boolean {
  return pendingLoads > 0;
}

/**
 * 与 React.lazy 等价，但会记录「页面分包正在加载」的状态，
 * 让 RouteLoadingOverlay 在切页真正需要等待时展示整屏转场插画 +「加载中......」。
 * （React Router 7 的切换走 startTransition，Suspense fallback 不一定显示，所以用显式计数。）
 */
export function lazyPage(loader: () => Promise<{ default: PageComponent }>) {
  return lazy(() => {
    pendingLoads += 1;
    notify();
    return loader().finally(() => {
      pendingLoads = Math.max(0, pendingLoads - 1);
      notify();
    });
  });
}

/** 页面分包加载期间显示的转场（固定在 AppShell 内，盖住整屏） */
export function RouteLoadingOverlay() {
  const loading = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return loading ? <LoadingTransition /> : null;
}
