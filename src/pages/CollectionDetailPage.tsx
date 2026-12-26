import { ArrowUpRight, Check, Gem, LoaderCircle, Lock, MapPin, Sparkles, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "../components/common/Button";
import { GamePage } from "../components/layout/GamePage";
import { EmptyState, ErrorState, LoadingState } from "../components/common/States";
import { formatDateTimeLabel } from "../domain/date";
import { errorMessage } from "../domain/errors";
import { ROOM_SCENE, getSlot } from "../domain/scene";
import { describeRule } from "../domain/unlockText";
import { collectionService, type CollectibleDetail } from "../services/collectionService";
import { unlockService } from "../services/unlockService";
import { useCollectionStore } from "../stores/useCollectionStore";
import { useRoomStore } from "../stores/useRoomStore";
import { confirmAction, toast } from "../stores/useUIStore";
import {
  COLLECTIBLE_CATEGORY_LABELS,
  ROOM_SLOT_TYPE_LABELS,
  type RoomSlot,
  type RoomSlotType,
} from "../types";

export function CollectionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<CollectibleDetail | null>(null);
  const [progress, setProgress] = useState<{ progress: number; target: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [story, setStory] = useState("");
  const [savingStory, setSavingStory] = useState(false);
  const [busy, setBusy] = useState(false);

  const roomItems = useRoomStore((s) => s.items);
  const ownedList = useCollectionStore((s) => s.owned);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const result = await collectionService.getCollectibleDetail(id);
      setDetail(result);
      setStory(result?.owned?.personalStory ?? "");
      if (result && !result.owned && result.rule) {
        const p = await unlockService.getRuleProgress(result.rule.id);
        setProgress(p);
      } else {
        setProgress(null);
      }
      await useRoomStore.getState().load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
    void useCollectionStore.getState().refreshOwned();
  }, [load]);

  useEffect(() => {
    // 其他入口（例如解锁弹窗或好友赠送）使拥有状态变化时同步刷新
    if (!id) return;
    const owned = ownedList.find((o) => o.templateId === id);
    if (owned && detail && !detail.owned) void load();
  }, [ownedList, id, detail, load]);

  const template = detail?.template;
  const owned = detail?.owned;
  const rule = detail?.rule;
  const placedItem = owned ? roomItems.find((item) => item.collectibleId === owned.id) : undefined;
  const placedSlot = placedItem ? getSlot(placedItem.slotId) : undefined;

  const matchingSlots: RoomSlot[] = template
    ? ROOM_SCENE.slots.filter((slot) => template.displaySlots.includes(slot.type))
    : [];

  const handleSaveStory = async () => {
    if (!owned) return;
    setSavingStory(true);
    try {
      await collectionService.updatePersonalStory(owned.id, story.trim());
      toast.success("个人故事已保存");
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingStory(false);
    }
  };

  const handlePlace = async (slotId: string) => {
    if (!owned || busy) return;
    setBusy(true);
    try {
      await collectionService.placeCollectible(owned.id, slotId);
      const slot = getSlot(slotId);
      toast.success(`已摆放到${slot?.label ?? "展示位"}`);
      await load();
      await useCollectionStore.getState().refreshOwned();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!owned || busy) return;
    setBusy(true);
    try {
      await collectionService.removeCollectible(owned.id);
      toast.success("已从房间收回，仍保留在图鉴里");
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRecord = async () => {
    if (!owned || !template) return;
    const ok = await confirmAction({
      title: "移除这件收藏记录？",
      message: `「${template.name}」将从图鉴和房间中移除，个人故事也会一起消失。\n如果它来自可重复达成的规则，移除后未来再次满足条件时会重新解锁。`,
      confirmLabel: "移除记录",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await collectionService.deleteCollectibleRecord(owned.id);
      toast.success("收藏记录已移除");
      navigate("/collection", { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <GamePage
      tone="#c9e6cf"
      icon="/ui/home/collection.webp"
      title={template?.name ?? "收藏品详情"}
      subtitle={template ? `${COLLECTIBLE_CATEGORY_LABELS[template.category]}${template.rarity ? ` · ${template.rarity}` : ""}` : undefined}
      onClose={() => navigate("/collection")}
    >
      <div className="qp-scroll gp-scroll">
        <div className="gp-inner" style={{ width: "100%", maxWidth: 880, margin: "0 auto" }}>
          {loading && <LoadingState label="打开收藏品…" />}
          {!loading && error && <ErrorState message={error} onRetry={() => void load()} />}
          {!loading && !error && !detail && (
            <div className="card">
              <EmptyState
                icon={<Gem size={24} aria-hidden />}
                title="没有找到这件收藏品"
                description="它可能属于旧版本，或者链接有误。"
                action={
                  <Button variant="primary" size="sm" onClick={() => navigate("/collection")}>
                    回到收藏图鉴
                  </Button>
                }
              />
            </div>
          )}

          {!loading && !error && template && (
            <div className="flex flex-col gap-3">
              <section className="card overflow-hidden">
                <div className="paper-texture relative flex flex-col items-center gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
                  <div className="relative flex h-[188px] w-[188px] shrink-0 items-center justify-center rounded-[36px] bg-cream shadow-[0_8px_24px_rgba(101,87,77,0.12)]">
                    <img
                      src={owned ? template.imageUrl : (template.silhouetteUrl ?? template.imageUrl)}
                      alt={owned ? template.name : `${template.name}的剪影`}
                      className={`h-[150px] w-[150px] object-contain ${owned ? "" : "silhouette"}`}
                      draggable={false}
                    />
                    {!owned && (
                      <span className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-ink/80 text-cream">
                        <Lock size={17} aria-hidden />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 text-center sm:text-left">
                    <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                      <span className={`chip ${owned ? "chip-forest" : "chip-outline"}`}>
                        {owned ? (
                          <>
                            <Check size={12} aria-hidden /> 已获得
                          </>
                        ) : (
                          "尚未获得"
                        )}
                      </span>
                      <span className="chip chip-sage">{COLLECTIBLE_CATEGORY_LABELS[template.category]}</span>
                      {template.rarity && <span className="chip chip-terracotta">{template.rarity}</span>}
                    </div>
                    <h2 className="mt-2 font-serif text-[24px] leading-tight text-ink">{template.name}</h2>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-soft">{template.description}</p>
                    <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
                      {template.displaySlots.map((slotType) => (
                        <span key={slotType} className="chip chip-outline">
                          <MapPin size={11} aria-hidden />
                          {ROOM_SLOT_TYPE_LABELS[slotType as RoomSlotType] ?? slotType}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {!owned && (
                <section className="card card-pad">
                  <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                    <Sparkles size={16} className="text-terracotta-deep" aria-hidden />
                    如何获得
                  </h3>
                  {rule ? (
                    <>
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-soft">{describeRule(rule)}</p>
                      {progress && (
                        <div className="mt-3">
                          <div className="flex items-center justify-between text-[12.5px] text-ink-soft">
                            <span>当前进度</span>
                            <span>
                              {Math.min(progress.progress, progress.target)} / {progress.target}
                            </span>
                          </div>
                          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-paper-deep">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-sage to-forest transition-[width] duration-500"
                              style={{
                                width: `${Math.min(100, Math.round((progress.progress / Math.max(1, progress.target)) * 100))}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                      <p className="mt-2.5 text-[12px] text-ink-faint">
                        解锁是自然发生的：条件由系统独立判断，不需要消耗积分，也不会因为生活节奏慢下来而丢失。
                      </p>
                    </>
                  ) : (
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-soft">
                      这件纪念品不在自动解锁规则中。可以通过好友互赠礼物等手动方式获得，也可以从好友页送出 / 收下一份附带它的礼物。
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link to="/friends" className="btn btn-ghost btn-sm">
                      去好友页看看
                      <ArrowUpRight size={15} aria-hidden />
                    </Link>
                    <Link to="/collection" className="btn btn-ghost btn-sm">
                      查看其他收藏品
                    </Link>
                  </div>
                </section>
              )}

              {owned && (
                <>
                  <section className="card card-pad">
                    <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                      <Sparkles size={16} className="text-terracotta-deep" aria-hidden />
                      收藏记录
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[12.5px] text-ink-soft">
                      <span className="chip chip-sage">获得于 {formatDateTimeLabel(owned.obtainedAt)}</span>
                      {rule && <span className="chip chip-outline">达成：{describeRule(rule)}</span>}
                    </div>
                    {detail.source && (
                      <div className="mt-2.5 rounded-2xl bg-paper/60 px-3.5 py-2.5 text-[13px] text-ink-soft">
                        来源：{detail.source.label}
                        {detail.source.missing && "（来源记录已被删除）"}
                        {detail.source.route && !detail.source.missing && (
                          <Link
                            to={detail.source.route}
                            className="ml-2 inline-flex items-center gap-0.5 font-semibold text-forest-deep underline underline-offset-2"
                          >
                            去看看
                            <ArrowUpRight size={13} aria-hidden />
                          </Link>
                        )}
                      </div>
                    )}
                  </section>

                  <section className="card card-pad">
                    <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                      <MapPin size={16} className="text-forest" aria-hidden />
                      摆放位置
                    </h3>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">
                      {placedSlot
                        ? `当前摆在房间的「${placedSlot.label}」。可以移动到其他合适的位置，或收回图鉴。`
                        : "选择房间里一个合适的展示位摆放；同一件收藏品只会出现在一个位置。"}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {matchingSlots.map((slot) => {
                        const isHere = placedItem?.slotId === slot.id;
                        const occupant = roomItems.find((item) => item.slotId === slot.id && item.id !== placedItem?.id);
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            disabled={busy || isHere}
                            onClick={() => void handlePlace(slot.id)}
                            className={`chip chip-btn !min-h-[40px] ${isHere ? "selected" : ""}`}
                            aria-pressed={isHere}
                          >
                            {isHere && <Check size={13} aria-hidden />}
                            {slot.label}
                            {occupant && !isHere && <span className="text-[11px] opacity-70">（会替换）</span>}
                          </button>
                        );
                      })}
                    </div>
                    {placedItem && (
                      <div className="mt-3">
                        <Button variant="ghost" size="sm" disabled={busy} onClick={() => void handleRemove()}>
                          <LoaderCircle
                            size={14}
                            className={busy ? "animate-spin" : "hidden"}
                            aria-hidden
                          />
                          从房间收回
                        </Button>
                      </div>
                    )}
                  </section>

                  <section className="card card-pad">
                    <h3 className="text-[15px] font-bold text-ink">我的个人故事</h3>
                    <p className="mt-1 text-[13px] text-ink-soft">
                      这件收藏品让你想起什么？写下来，它只保存在你的本地存档里。
                    </p>
                    <textarea
                      className="input mt-2.5 !min-h-[110px]"
                      value={story}
                      maxLength={1000}
                      rows={4}
                      onChange={(event) => setStory(event.target.value)}
                      placeholder="例如：拿到它的那天，窗外正在下雨……"
                      aria-label="收藏品个人故事"
                    />
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[11.5px] text-ink-faint">{story.length}/1000</span>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={savingStory || story.trim() === (owned.personalStory ?? "")}
                        onClick={() => void handleSaveStory()}
                      >
                        {savingStory && <LoaderCircle size={14} className="animate-spin" aria-hidden />}
                        保存故事
                      </Button>
                    </div>
                  </section>

                  <section className="card card-pad border-danger/20">
                    <h3 className="text-[14.5px] font-bold text-ink">移除收藏记录</h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">
                      如果只是不想摆在房间里，使用上面的「从房间收回」即可。移除记录会让它重新变为剪影，个人故事也会丢失。
                    </p>
                    <div className="mt-2.5">
                      <Button variant="danger-ghost" size="sm" disabled={busy} onClick={() => void handleDeleteRecord()}>
                        <Trash2 size={14} aria-hidden />
                        移除这件收藏记录
                      </Button>
                    </div>
                  </section>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </GamePage>
  );
}
