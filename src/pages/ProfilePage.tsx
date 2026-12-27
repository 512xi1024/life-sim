import { motion } from "framer-motion";
import {
  BookHeart,
  CalendarRange,
  Camera,
  CheckCircle2,
  FolderKanban,
  Gem,
  Lightbulb,
  LoaderCircle,
  Map as MapIcon,
  Save,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/common/Button";
import { FileImage } from "../components/common/FileImage";
import { GamePage } from "../components/layout/GamePage";
import { ErrorState, LoadingState } from "../components/common/States";
import { TagSelector } from "../components/common/TagSelector";
import { MomentCard } from "../components/moments/MomentCard";
import { errorMessage } from "../domain/errors";
import { ACCEPTED_IMAGE_TYPES } from "../infra/imageStorage";
import { momentService, type MomentEntry } from "../services/momentService";
import { profileService, type YearReview } from "../services/profileService";
import { useMomentStore } from "../stores/useMomentStore";
import { useProjectStore } from "../stores/useProjectStore";
import { useUserStore } from "../stores/useUserStore";
import { confirmAction, toast } from "../stores/useUIStore";
import { MOOD_OPTIONS, PROJECT_STATUS_LABELS } from "../types";

const INTEREST_SUGGESTIONS = ["阅读", "散步", "电影", "音乐", "摄影", "烹饪", "手作", "运动", "旅行", "绘画", "写日记", "园艺"];

const MONTH_LABELS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];

function moodLabel(value: string): string {
  const found = MOOD_OPTIONS.find((m) => m.value === value);
  return found ? `${found.emoji} ${found.label}` : value;
}

export function ProfilePage() {
  const profile = useUserStore((s) => s.profile);
  const loading = useUserStore((s) => s.loading);
  const error = useUserStore((s) => s.error);
  const stats = useUserStore((s) => s.stats);
  const statsLoading = useUserStore((s) => s.statsLoading);

  const projects = useProjectStore((s) => s.projects);
  const tags = useMomentStore((s) => s.tags);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [review, setReview] = useState<YearReview | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [nickname, setNickname] = useState("");
  const [bio, setBio] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const [recentMoments, setRecentMoments] = useState<MomentEntry[]>([]);
  const [momentsLoading, setMomentsLoading] = useState(false);

  useEffect(() => {
    void useUserStore.getState().loadProfile();
    void useUserStore.getState().loadStats().catch((err: unknown) => toast.error(errorMessage(err)));
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
    void useMomentStore.getState().refreshTags();
    let cancelled = false;
    setMomentsLoading(true);
    momentService
      .getMomentEntries({})
      .then((entries) => {
        if (!cancelled) setRecentMoments(entries.slice(0, 3));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setMomentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!profile) return;
    setNickname(profile.nickname);
    setBio(profile.bio);
    setInterests(profile.interests);
  }, [profile]);

  useEffect(() => {
    let cancelled = false;
    setReviewLoading(true);
    setReviewError(null);
    profileService
      .getYearReview(year)
      .then((result) => {
        if (!cancelled) setReview(result);
      })
      .catch((err: unknown) => {
        if (!cancelled) setReviewError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setReviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [year, stats]);

  const dirty = Boolean(
    profile &&
      (nickname.trim() !== profile.nickname || bio.trim() !== profile.bio || interests.join("|") !== profile.interests.join("|")),
  );

  const projectNames = useMemo(() => new Map(projects.map((p) => [p.id, p.title])), [projects]);
  const tagSuggestions = useMemo(
    () => Array.from(new Set([...tags.map((t) => t.name), ...INTEREST_SUGGESTIONS])),
    [tags],
  );

  const handleSaveProfile = async () => {
    if (!nickname.trim()) {
      toast.error("昵称不能为空");
      return;
    }
    setSavingProfile(true);
    try {
      await useUserStore.getState().saveProfile({
        nickname: nickname.trim(),
        bio: bio.trim(),
        interests,
      });
      toast.success("个人档案已保存");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarSelected = async (file: File | undefined) => {
    if (avatarInputRef.current) avatarInputRef.current.value = "";
    if (!file) return;
    setAvatarBusy(true);
    try {
      await useUserStore.getState().uploadAvatar(file);
      toast.success("头像已更新");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    const ok = await confirmAction({
      title: "移除头像？",
      message: "头像图片会从本地存档中清理，昵称与其他资料不受影响。",
      confirmLabel: "移除头像",
      danger: true,
    });
    if (!ok) return;
    setAvatarBusy(true);
    try {
      await useUserStore.getState().removeAvatar();
      toast.success("头像已移除");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAvatarBusy(false);
    }
  };

  const maxMonth = review ? Math.max(1, ...review.months) : 1;
  const yearOptions = [currentYear, currentYear - 1, currentYear - 2];
  const statCards = [
    { label: "累计完成", value: stats?.tasksCompleted ?? 0, unit: "次任务", icon: CheckCircle2, tone: "bg-sage-soft text-forest-deep" },
    { label: "生活瞬间", value: stats?.moments ?? 0, unit: "条记录", icon: BookHeart, tone: "bg-terracotta-soft text-[#8f5e43]" },
    { label: "探索节点", value: stats?.nodesExplored ?? 0, unit: "个节点", icon: MapIcon, tone: "bg-sage-soft text-forest-deep" },
    { label: "收藏图鉴", value: `${stats?.collectiblesOwned ?? 0}/${stats?.templatesTotal ?? 0}`, unit: "件收藏", icon: Gem, tone: "bg-[#f3ead2] text-[#8a6a1f]" },
  ];

  return (
    <GamePage
      tone="#d7e8c9"
      icon="/ui/home/avatar.webp"
      title="个人档案"
      subtitle="慢慢认识自己，也是一种长期项目"
    >
      <div className="qp-scroll gp-scroll">
        <div className="gp-inner">
          {loading && !profile && <LoadingState label="翻开档案…" />}
          {!loading && error && !profile && (
            <ErrorState message={error} onRetry={() => void useUserStore.getState().loadProfile()} />
          )}

          {profile && (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
              {/* 左侧：身份 + 编辑 */}
              <div className="flex min-w-0 flex-col gap-3">
                <section className="card overflow-hidden">
                  <div className="paper-texture flex flex-col items-center px-4 pb-4 pt-5 text-center">
                    <div className="relative">
                      <div className="flex h-[104px] w-[104px] items-center justify-center overflow-hidden rounded-full border-4 border-cream bg-sage-soft text-forest-deep shadow-[0_8px_20px_rgba(101,87,77,0.16)]">
                        {profile.avatarFileId ? (
                          <FileImage fileId={profile.avatarFileId} alt={`${profile.nickname}的头像`} className="h-full w-full" />
                        ) : (
                          <span className="flex flex-col items-center gap-0.5">
                            <UserRound size={34} aria-hidden />
                            <span className="text-[11px] font-semibold">还没有头像</span>
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="absolute bottom-0 right-0 flex h-10 w-10 items-center justify-center rounded-full border-2 border-cream bg-forest text-white shadow-md transition-colors hover:bg-forest-deep disabled:opacity-60"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={avatarBusy}
                        aria-label="更换头像"
                      >
                        {avatarBusy ? <LoaderCircle size={17} className="animate-spin" aria-hidden /> : <Camera size={17} aria-hidden />}
                      </button>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept={ACCEPTED_IMAGE_TYPES.join(",")}
                        className="hidden"
                        onChange={(event) => void handleAvatarSelected(event.target.files?.[0])}
                        aria-label="选择头像图片"
                      />
                    </div>
                    <h2 className="mt-3 font-serif text-[22px] font-bold leading-tight text-ink">{profile.nickname}</h2>
                    {profile.bio && <p className="mt-1 max-w-[300px] break-words text-[13px] leading-relaxed text-ink-soft">{profile.bio}</p>}
                    {profile.interests.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                        {profile.interests.map((interest) => (
                          <span key={interest} className="chip chip-sage">
                            {interest}
                          </span>
                        ))}
                      </div>
                    )}
                    {profile.avatarFileId && (
                      <button
                        type="button"
                        className="mt-2 inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 text-[12px] font-semibold text-ink-soft transition-colors hover:bg-danger-soft hover:text-danger"
                        onClick={() => void handleRemoveAvatar()}
                        disabled={avatarBusy}
                      >
                        <Trash2 size={13} aria-hidden />
                        移除头像
                      </button>
                    )}
                    <p className="mt-2 text-[11.5px] text-ink-faint">
                      头像支持 JPG / PNG / WebP，不超过 10MB，上传后会自动转为 WebP 压缩保存在本地。
                    </p>
                  </div>
                </section>

                <section className="card card-pad">
                  <h3 className="text-[15px] font-bold text-ink">编辑档案</h3>
                  <div className="mt-2.5 flex flex-col gap-3">
                    <div>
                      <label className="field-label" htmlFor="profile-nickname">
                        昵称
                      </label>
                      <input
                        id="profile-nickname"
                        className="input"
                        value={nickname}
                        maxLength={30}
                        onChange={(event) => setNickname(event.target.value)}
                        placeholder="怎么称呼你？"
                      />
                    </div>
                    <div>
                      <label className="field-label" htmlFor="profile-bio">
                        一句话介绍
                      </label>
                      <textarea
                        id="profile-bio"
                        className="input !min-h-[76px]"
                        value={bio}
                        maxLength={200}
                        rows={2}
                        onChange={(event) => setBio(event.target.value)}
                        placeholder="想对自己说的话，或者最近的生活状态"
                      />
                    </div>
                    <div>
                      <span className="field-label">兴趣标签</span>
                      <TagSelector
                        value={interests}
                        onChange={setInterests}
                        suggestions={tagSuggestions}
                        max={12}
                        placeholder="输入兴趣后回车，例如：陶艺"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={!dirty || savingProfile}
                        onClick={() => {
                          setNickname(profile.nickname);
                          setBio(profile.bio);
                          setInterests(profile.interests);
                        }}
                      >
                        还原修改
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={!dirty || savingProfile}
                        onClick={() => void handleSaveProfile()}
                      >
                        {savingProfile ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <Save size={15} aria-hidden />}
                        保存档案
                      </Button>
                    </div>
                  </div>
                </section>
              </div>

              {/* 右侧：统计、年度回顾、项目与瞬间 */}
              <div className="flex min-w-0 flex-col gap-3">
                <section aria-label="生活统计">
                  {statsLoading && !stats && <LoadingState label="数一数走过的路…" />}
                  {stats && (
                    <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
                      {statCards.map((card) => {
                        const Icon = card.icon;
                        return (
                          <div key={card.label} className="card card-pad flex flex-col">
                            <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.tone}`}>
                              <Icon size={18} aria-hidden />
                            </div>
                            <div className="mt-2 font-serif text-[24px] font-bold leading-none text-ink">{card.value}</div>
                            <div className="mt-1 text-[12px] text-ink-soft">
                              {card.label} · {card.unit}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* 年度回顾 */}
                <section className="card card-pad" aria-label="年度回顾">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                      <CalendarRange size={16} className="text-forest" aria-hidden />
                      年度回顾
                    </h3>
                    <div className="flex items-center gap-1 rounded-full bg-paper-deep/70 p-1">
                      {yearOptions.map((y) => (
                        <button
                          key={y}
                          type="button"
                          onClick={() => setYear(y)}
                          aria-pressed={year === y}
                          className={`min-h-[36px] rounded-full px-3 text-[12.5px] font-semibold transition-colors ${
                            year === y ? "bg-cream text-ink shadow-sm" : "text-ink-soft hover:text-ink"
                          }`}
                        >
                          {y}
                        </button>
                      ))}
                    </div>
                  </div>

                  {reviewLoading && !review && <LoadingState label="整理这一年…" />}
                  {reviewError && !review && <ErrorState message={reviewError} onRetry={() => setYear(year)} />}
                  {review && (
                    <div className="mt-3">
                      <div className="flex h-[132px] items-end gap-1.5 rounded-2xl bg-paper/60 px-2.5 pb-2 pt-3" role="img" aria-label={`${review.year} 年每月生活瞬间数量`}>
                        {review.months.map((count, index) => (
                          <div key={index} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                            <span className="text-[10px] font-semibold text-ink-soft">{count > 0 ? count : ""}</span>
                            <motion.div
                              className="w-full max-w-[26px] rounded-t-lg bg-gradient-to-t from-sage to-forest"
                              initial={{ height: 0 }}
                              animate={{ height: Math.max(3, Math.round((count / maxMonth) * 78)) }}
                              transition={{ type: "spring", stiffness: 180, damping: 24, delay: index * 0.02 }}
                              title={`${MONTH_LABELS[index]}：${count} 条`}
                            />
                            <span className="text-[9.5px] text-ink-faint">{index + 1}</span>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div className="rounded-2xl bg-paper/70 px-3 py-2">
                          <div className="text-[11px] text-ink-faint">年度瞬间</div>
                          <div className="text-[17px] font-bold text-ink">{review.moments}</div>
                        </div>
                        <div className="rounded-2xl bg-paper/70 px-3 py-2">
                          <div className="text-[11px] text-ink-faint">完成任务</div>
                          <div className="text-[17px] font-bold text-ink">{review.tasksCompleted}</div>
                        </div>
                        <div className="rounded-2xl bg-paper/70 px-3 py-2">
                          <div className="text-[11px] text-ink-faint">新获收藏</div>
                          <div className="text-[17px] font-bold text-ink">{review.collectiblesObtained}</div>
                        </div>
                        <div className="rounded-2xl bg-paper/70 px-3 py-2">
                          <div className="text-[11px] text-ink-faint">归档项目</div>
                          <div className="text-[17px] font-bold text-ink">{review.archivedProjects}</div>
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-col gap-2 text-[12.5px] text-ink-soft sm:flex-row">
                        <div className="min-w-0 flex-1 rounded-2xl bg-paper/70 px-3 py-2">
                          <div className="mb-1 flex items-center gap-1 text-[11.5px] font-semibold text-ink-faint">
                            <Sparkles size={12} aria-hidden />
                            最常出现的标签
                          </div>
                          {review.topTags.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {review.topTags.map((tag) => (
                                <span key={tag.name} className="chip chip-sage">
                                  #{tag.name} {tag.count}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-ink-faint">这一年还没有带标签的瞬间</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 rounded-2xl bg-paper/70 px-3 py-2">
                          <div className="mb-1 flex items-center gap-1 text-[11.5px] font-semibold text-ink-faint">
                            <Lightbulb size={12} aria-hidden />
                            心情分布
                          </div>
                          {review.moodCounts.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {review.moodCounts.map((mood) => (
                                <span key={mood.mood} className="chip chip-outline">
                                  {moodLabel(mood.mood)} {mood.count}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-ink-faint">这一年还没有记录心情</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {/* 我的长期项目 */}
                <section className="card card-pad" aria-label="我的长期项目">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                      <FolderKanban size={16} className="text-forest" aria-hidden />
                      我的长期项目
                    </h3>
                    <Link to="/projects" className="text-[12.5px] font-semibold text-forest-deep underline underline-offset-2">
                      全部项目
                    </Link>
                  </div>
                  {projects.length === 0 ? (
                    <p className="mt-2 text-[13px] text-ink-soft">还没有长期项目，可以在项目页创建第一张地图。</p>
                  ) : (
                    <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                      {projects.slice(0, 6).map((project) => (
                        <li key={project.id}>
                          <Link
                            to={`/projects/${project.id}`}
                            className="flex min-h-[46px] items-center gap-2 rounded-2xl bg-paper/70 px-3 py-1.5 transition-colors hover:bg-sage-soft/70"
                          >
                            <span
                              className="h-6 w-1.5 shrink-0 rounded-full"
                              style={{ background: project.themeColor }}
                              aria-hidden
                            />
                            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">
                              {project.title}
                            </span>
                            <span className="chip chip-outline shrink-0 !text-[11px]">
                              {PROJECT_STATUS_LABELS[project.status]}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* 最近的瞬间 */}
                <section aria-label="最近的生活瞬间">
                  <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
                    <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                      <BookHeart size={16} className="text-terracotta-deep" aria-hidden />
                      最近的瞬间
                    </h3>
                    <Link to="/moments" className="text-[12.5px] font-semibold text-forest-deep underline underline-offset-2">
                      时间轴
                    </Link>
                  </div>
                  {momentsLoading && <LoadingState label="翻看最近记录…" />}
                  {!momentsLoading && recentMoments.length === 0 && (
                    <div className="card card-pad text-[13px] text-ink-soft">还没有生活瞬间，去「瞬间」记录真实发生的一刻吧。</div>
                  )}
                  {!momentsLoading && recentMoments.length > 0 && (
                    <div className="flex flex-col gap-2.5">
                      {recentMoments.map((entry) => (
                        <MomentCard key={entry.moment.id} entry={entry} projectNames={projectNames} compact />
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>
      </div>
    </GamePage>
  );
}
