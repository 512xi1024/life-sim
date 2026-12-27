import { Component, Fragment, Suspense, lazy, useEffect, useMemo, useState, type ErrorInfo, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { renderAvatar } from "./assets/avatarArt";
import { AppLayout } from "./components/layout/AppLayout";
import { GamePage } from "./components/layout/GamePage";
import { ConfirmDialog } from "./components/common/ConfirmDialog";
import { ToastViewport } from "./components/common/Toast";
import { UnlockOverlay } from "./components/collection/UnlockOverlay";
import { OnboardingStory } from "./components/onboarding/OnboardingStory";
import { initializeDatabase } from "./infra/seed";
import { ambient } from "./services/ambientService";
import { furnitureService } from "./services/furnitureService";
import { rewardService } from "./services/rewardService";
import { sound } from "./services/soundService";
import { unlockService } from "./services/unlockService";
import { wardrobeService } from "./services/wardrobeService";
import { toast, useUIStore } from "./stores/useUIStore";
import { useAvatarStore } from "./stores/useAvatarStore";
import { usePresenceStore } from "./stores/usePresenceStore";
import { useUserStore } from "./stores/useUserStore";
// 路由级代码分割（修改2）：所有页面按需懒加载，让主包降到 500kB 以下。
// 页面均为命名导出，lazy 需用 .then 转成默认导出。
const DailyPage = lazy(() => import("./pages/DailyPage").then((m) => ({ default: m.DailyPage })));
const DressUpPage = lazy(() => import("./pages/DressUpPage").then((m) => ({ default: m.DressUpPage })));
const HomePage = lazy(() => import("./pages/HomePage").then((m) => ({ default: m.HomePage })));
const ProjectsPage = lazy(() => import("./pages/ProjectsPage").then((m) => ({ default: m.ProjectsPage })));
const ProjectDetailPage = lazy(() => import("./pages/ProjectDetailPage").then((m) => ({ default: m.ProjectDetailPage })));
const MomentsPage = lazy(() => import("./pages/MomentsPage").then((m) => ({ default: m.MomentsPage })));
const MomentDetailPage = lazy(() => import("./pages/MomentDetailPage").then((m) => ({ default: m.MomentDetailPage })));
const CollectionPage = lazy(() => import("./pages/CollectionPage").then((m) => ({ default: m.CollectionPage })));
const CollectionDetailPage = lazy(() => import("./pages/CollectionDetailPage").then((m) => ({ default: m.CollectionDetailPage })));
const FriendsPage = lazy(() => import("./pages/FriendsPage").then((m) => ({ default: m.FriendsPage })));
const FriendDetailPage = lazy(() => import("./pages/FriendDetailPage").then((m) => ({ default: m.FriendDetailPage })));
const ProfilePage = lazy(() => import("./pages/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const StudyRoomPage = lazy(() => import("./pages/StudyRoomPage").then((m) => ({ default: m.StudyRoomPage })));

/** 3D 房间实验页：懒加载，three.js 不进主包 */
const Room3DLab = lazy(() => import("./pages/lab/Room3DLab"));

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null; attempt: number }
> {
  state: { error: Error | null; attempt: number } = { error: null, attempt: 0 };
  private autoRetryTimer: number | null = null;
  private autoRetried = false;

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("LIFE / SIM 页面渲染出错：", error, info);
    // 这类 DOM 时序错误大多是一次性的：自动重挂一次组件树，成功后用户完全无感
    if (this.autoRetried) return;
    this.autoRetried = true;
    this.autoRetryTimer = window.setTimeout(() => {
      this.autoRetryTimer = null;
      this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));
    }, 350);
  }

  componentWillUnmount(): void {
    if (this.autoRetryTimer !== null) window.clearTimeout(this.autoRetryTimer);
  }

  private handleRetry = (): void => {
    this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));
  };

  render(): ReactNode {
    if (!this.state.error) {
      return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
    }
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-paper p-4">
        <div className="card card-pad w-full max-w-[420px] text-center">
          <h1 className="font-serif text-[20px] font-bold text-ink">页面遇到了一点问题</h1>
          <p className="mt-2 break-words text-[13px] leading-relaxed text-ink-soft">
            {this.state.error.message || "发生了未知错误"}
          </p>
          <p className="mt-1.5 text-[12px] text-ink-faint">
            {this.autoRetried ? "已自动重试一次，仍未恢复。你的本地数据没有丢失，可以重试或重新载入应用继续使用。" : "正在自动重试…"}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button type="button" className="btn btn-primary" onClick={this.handleRetry}>
              重试一下
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                window.location.href = "/";
              }}
            >
              重新载入应用
            </button>
          </div>
        </div>
      </div>
    );
  }
}

function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <GamePage
      tone="#cfdcea"
      title="这里没有这片风景"
      subtitle="你访问的页面不存在，可能是链接写错了，或者那条记录已经被删除。"
      onClose={() => navigate("/")}
    >
      <div className="qp-empty" style={{ flex: 1, width: "100%" }}>
        <span style={{ fontSize: 46, lineHeight: 1 }} aria-hidden>
          🧭
        </span>
        <button type="button" className="qp-btn primary" onClick={() => navigate("/")}>
          回到我的小屋
        </button>
      </div>
    </GamePage>
  );
}

function AppShell() {
  const reduceMotion = useUserStore((s) => s.reduceMotion);
  const soundEnabled = useUserStore((s) => s.soundEnabled);
  const ambientEnabled = useUserStore((s) => s.ambientEnabled);
  const onboardingCompleted = useUserStore((s) => s.onboardingCompleted);

  useEffect(() => {
    const unsubscribe = unlockService.subscribe((result) => {
      useUIStore.getState().pushUnlocked([result]);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    // 完成任务发放套装奖励时，给一个游戏化的「奖励入柜」反馈
    const unsubscribe = rewardService.subscribe(({ set, template, duplicate, complete }) => {
      if (duplicate) {
        toast.info(`重复掉落：「${template.name}」（${set.name}）已经拥有啦`);
        return;
      }
      if (complete) {
        toast.success(`「${set.name}」集齐啦！「${template.name}」是最后一枚 ✦`);
      } else {
        toast.success(`奖励入柜：「${template.name}」（${set.name}）`);
      }
      sound.play("unlock");
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    // 衣橱掉落反馈：完成任务掉落换装部件时，全局提示 + 音效
    const unsubscribe = wardrobeService.subscribe((drop) => {
      if (drop.duplicate) {
        toast.info(`衣橱掉落重复：「${drop.name}」（${drop.rarity}），已经拥有啦`);
      } else {
        toast.success(`衣橱掉落（${drop.rarity}）：「${drop.name}」`);
        sound.play("unlock");
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    // 家具轨道掉落反馈：专注完成掉落家具时，全局提示 + 音效（可摆进房间替换）
    const unsubscribe = furnitureService.subscribe(({ template }) => {
      toast.success(`家具掉落：「${template.name}」，去房间摆出来吧 ✦`);
      sound.play("unlock");
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    // 长期项目通关奖励：全部节点点亮时全局庆祝 + 高品质收藏品清单
    const unsubscribe = rewardService.subscribeCompletion(({ project, templates }) => {
      if (templates.length) {
        toast.success(
          `🎉 项目「${project.title}」完成！掉落 ${templates.length} 件高品质收藏品：${templates
            .map((t) => t.name)
            .join("、")}`,
        );
      } else {
        toast.success(`🎉 项目「${project.title}」完成！`);
      }
      sound.play("unlock");
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    document.documentElement.dataset.reduceMotion = reduceMotion ? "true" : "false";
  }, [reduceMotion]);

  useEffect(() => {
    sound.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    // 首页白噪音：开关在主界面，但开启后跨页面持续播放。
    // 注意：不在依赖切换时 cleanup，否则用户点击开启后先被 stop 再 start 会丢失手势时机。
    if (ambientEnabled) {
      ambient.start();
    } else {
      ambient.stop();
    }
  }, [ambientEnabled]);

  useEffect(() => {
    return () => {
      ambient.stop();
    };
  }, []);

  return (
    <>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/daily" element={<DailyPage />} />
          <Route path="/dressup" element={<DressUpPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/:id" element={<ProjectDetailPage />} />
          <Route path="/moments" element={<MomentsPage />} />
          <Route path="/moments/:id" element={<MomentDetailPage />} />
          <Route path="/collection" element={<CollectionPage />} />
          <Route path="/collection/:id" element={<CollectionDetailPage />} />
          <Route path="/friends" element={<FriendsPage />} />
          <Route path="/friends/:id" element={<FriendDetailPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/study" element={<StudyRoomPage />} />
          <Route
            path="/lab/room3d"
            element={
              <Suspense fallback={<div className="p-6 text-[13px] text-ink-soft">正在加载 3D 实验…</div>}>
                <Room3DLab />
              </Suspense>
            }
          />
          <Route path="/home" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
      {!onboardingCompleted && <OnboardingStory />}
      <UnlockOverlay />
      <ConfirmDialog />
      <ToastViewport />
    </>
  );
}

export function App() {
  const [bootState, setBootState] = useState<"loading" | "ready" | "error">("loading");
  const [bootError, setBootError] = useState<string>("");
  // 开屏角色 = 用户换装后的虚拟伙伴形象（init 完成后自动切换成存档形象）
  const splashAvatarConfig = useAvatarStore((s) => s.config);
  const splashAvatar = useMemo(() => renderAvatar(splashAvatarConfig, 96), [splashAvatarConfig]);

  useEffect(() => {
    let cancelled = false;
    const boot = async () => {
      setBootState("loading");
      try {
        await initializeDatabase();
        await useUserStore.getState().init();
        // 伙伴形象与桌面宠物设置并行加载（失败不阻塞启动，store 内部有兜底）
        await Promise.all([useAvatarStore.getState().init(), usePresenceStore.getState().init()]);
        if (!cancelled) setBootState("ready");
      } catch (error) {
        if (cancelled) return;
        setBootError(error instanceof Error ? error.message : String(error));
        setBootState("error");
      }
    };
    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  if (bootState === "loading") {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-paper px-4 text-center">
        <div className="paper-texture flex h-24 w-24 items-center justify-center overflow-hidden rounded-[28px] bg-cream shadow-[0_8px_24px_rgba(101,87,77,0.12)]">
          <img src={splashAvatar} alt="你的伙伴" className="h-full w-full object-contain" draggable={false} />
        </div>
        <div className="font-serif text-[20px] font-bold text-ink">LIFE / SIM</div>
        <div className="flex items-center gap-2 text-[13px] text-ink-soft" role="status">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-sage/40 border-t-forest" aria-hidden />
          正在打开你的小屋…
        </div>
      </div>
    );
  }

  if (bootState === "error") {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-paper p-4">
        <div className="card card-pad w-full max-w-[440px] text-center" role="alert">
          <h1 className="font-serif text-[20px] font-bold text-ink">无法打开本地存档</h1>
          <p className="mt-2 break-words text-[13px] leading-relaxed text-ink-soft">{bootError}</p>
          <p className="mt-1.5 text-[12px] text-ink-faint">
            请确认浏览器允许本地站点使用 IndexedDB（例如不是完全禁用 Cookie / 站点数据的隐私模式），然后重试。
          </p>
          <button type="button" className="btn btn-primary mt-4" onClick={() => window.location.reload()}>
            重新尝试
          </button>
        </div>
      </div>
    );
  }

  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AppErrorBoundary>
  );
}

export default App;
