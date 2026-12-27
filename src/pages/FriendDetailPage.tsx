import { motion } from "framer-motion";
import {
  BookOpen,
  Check,
  Gift,
  LoaderCircle,
  MessageCircle,
  Pencil,
  Send,
  Sparkles,
  Target,
  Trash2,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { RoomScene, type PlacedRoomEntry } from "../components/room/RoomScene";
import { Button } from "../components/common/Button";
import { GamePage } from "../components/layout/GamePage";
import { EmptyState, LoadingState } from "../components/common/States";
import { FriendFormModal } from "../components/friends/FriendFormModal";
import { formatDateTimeLabel } from "../domain/date";
import { errorMessage } from "../domain/errors";
import { friendCodeOf, friendService, isFriendOnline } from "../services/friendService";
import { useCollectionStore } from "../stores/useCollectionStore";
import { useFriendStore } from "../stores/useFriendStore";
import { confirmAction, toast } from "../stores/useUIStore";
import type { CollectibleTemplate, Message } from "../types";

export function FriendDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [giftTemplates, setGiftTemplates] = useState<CollectibleTemplate[]>([]);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [giftingId, setGiftingId] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const friend = useFriendStore((s) => s.currentFriend);
  const messages = useFriendStore((s) => s.messages);
  const loading = useFriendStore((s) => s.messagesLoading);
  const error = useFriendStore((s) => s.error);
  const owned = useCollectionStore((s) => s.owned);
  const templates = useCollectionStore((s) => s.templates);

  const loadGiftTemplates = useCallback(async () => {
    try {
      setGiftTemplates(await friendService.listFriendshipGifts());
    } catch {
      setGiftTemplates([]);
    }
  }, []);

  useEffect(() => {
    if (!id) return;
    void useFriendStore.getState().loadFriend(id);
    void loadGiftTemplates();
    if (useCollectionStore.getState().templates.length === 0) {
      void useCollectionStore.getState().refreshOwned();
    }
  }, [id, loadGiftTemplates]);

  const templateById = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const ownedTemplateIds = useMemo(() => new Set(owned.map((o) => o.templateId)), [owned]);

  const placed: PlacedRoomEntry[] = useMemo(() => {
    if (!friend) return [];
    const result: PlacedRoomEntry[] = [];
    for (const item of friend.roomItems) {
      const template = templateById.get(item.templateId);
      if (!template) continue;
      result.push({
        slotId: item.slotId,
        templateId: template.id,
        name: template.name,
        imageUrl: template.imageUrl,
      });
    }
    return result;
  }, [friend, templateById]);

  const sortedMessages = useMemo(
    () => [...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [messages],
  );

  const handleSend = async () => {
    if (!id || sending) return;
    const content = text.trim();
    if (!content) {
      toast.error("写点什么再发送吧");
      return;
    }
    setSending(true);
    try {
      await useFriendStore.getState().postMessage(id, content);
      setText("");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (message: Message) => {
    try {
      await useFriendStore.getState().deleteOwnMessage(message.id);
      toast.info("留言已删除");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const handleClaim = async (message: Message) => {
    if (claimingId) return;
    setClaimingId(message.id);
    try {
      const result = await useFriendStore.getState().claimGift(message.id);
      await useCollectionStore.getState().refreshOwned();
      if (result.granted) {
        toast.success(`收下了「${result.template.name}」，已存进收藏图鉴，可以摆进房间了`);
      } else {
        toast.info(`你已经拥有「${result.template.name}」，礼物已收下`);
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setClaimingId(null);
    }
  };

  const handleSendGift = async (template: CollectibleTemplate) => {
    if (!id || giftingId) return;
    setGiftingId(template.id);
    try {
      const result = await useFriendStore.getState().sendGift(id, template.id);
      await useCollectionStore.getState().refreshOwned();
      if (result.granted) {
        toast.success(`把「${template.name}」送给了${friend?.name ?? "好友"}，它也进入了你的收藏`);
      } else {
        toast.success(`「${template.name}」已送出，留言已送达`);
      }
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setGiftingId(null);
    }
  };

  const handleDeleteFriend = async () => {
    if (!friend || !id || deleting) return;
    const ok = await confirmAction({
      title: `删除好友「${friend.name}」？`,
      message: "好友资料和你们之间的留言会一起删除；收藏品、展示柜和房间布置不受影响。",
      confirmLabel: "删除好友",
      danger: true,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await useFriendStore.getState().deleteFriend(friend.id);
      toast.success(`已删除好友「${friend.name}」`);
      navigate("/friends");
    } catch (err) {
      toast.error(errorMessage(err));
      setDeleting(false);
    }
  };

  return (
    <GamePage
      tone="#f3d5e6"
      icon="/ui/home/friends.webp"
      title={friend ? `${friend.name}的小屋` : "好友的小屋"}
      subtitle={friend?.statusText}
      onClose={() => navigate("/friends")}
    >
      <div className="qp-scroll gp-scroll">
        <div className="gp-inner">
          {loading && !friend && <LoadingState label="敲门中…" />}
          {!loading && !friend && (
            <div className="card">
              <EmptyState
                icon={<Users size={24} aria-hidden />}
                title={error ? "没能读取好友信息" : "没有找到这位好友"}
                description={error ?? "链接可能有误，或者数据已被重置。"}
                action={
                  <Button variant="primary" size="sm" onClick={() => navigate("/friends")}>
                    回到好友列表
                  </Button>
                }
              />
            </div>
          )}

          {friend && (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
              {/* 左侧：好友资料、房间、挑战 */}
              <div className="flex min-w-0 flex-col gap-3">
                <section className="card card-pad">
                  <div className="flex items-start gap-3">
                    <span
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-[30px] shadow-inner"
                      style={{ background: `${friend.avatarColor}40` }}
                      aria-hidden
                    >
                      {friend.avatarEmoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="font-serif text-[20px] font-bold leading-tight text-ink">{friend.name}</h2>
                        <span className={friend.custom ? "chip chip-sage" : "chip chip-outline"}>
                          {friend.custom ? "联机好友" : "演示好友"}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-ink-faint">
                        <span className="inline-flex items-center gap-1">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isFriendOnline(friend) ? "bg-forest" : "bg-ink-faint/50"
                            }`}
                            aria-hidden
                          />
                          {isFriendOnline(friend) ? "在线" : "离线"}
                        </span>
                        <span>·</span>
                        <span className="font-mono tracking-[0.06em]">{friendCodeOf(friend)}</span>
                      </div>
                      <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{friend.bio}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {friend.interests.map((interest) => (
                          <span key={interest} className="chip chip-outline">
                            {interest}
                          </span>
                        ))}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button variant="soft" size="sm" onClick={() => navigate("/study")}>
                          <BookOpen size={14} aria-hidden />
                          一起去自习室
                        </Button>
                        <Button variant="soft" size="sm" onClick={() => setEditOpen(true)}>
                          <Pencil size={14} aria-hidden />
                          编辑资料
                        </Button>
                        <Button
                          variant="danger-ghost"
                          size="sm"
                          disabled={deleting}
                          onClick={() => void handleDeleteFriend()}
                        >
                          {deleting ? (
                            <LoaderCircle size={14} className="animate-spin" aria-hidden />
                          ) : (
                            <Trash2 size={14} aria-hidden />
                          )}
                          删除好友
                        </Button>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="card overflow-hidden p-2 sm:p-2.5" aria-label={`${friend.name}的房间（只读参观）`}>
                  <div className="mb-2 flex items-center justify-between gap-2 px-1.5 pt-1">
                    <h3 className="flex items-center gap-1.5 text-[14.5px] font-bold text-ink">
                      <Sparkles size={15} className="text-terracotta-deep" aria-hidden />
                      {friend.name}的房间
                    </h3>
                    <span className="text-[11.5px] text-ink-faint">只读参观</span>
                  </div>
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-[20px] bg-paper-deep/40">
                    <RoomScene placed={placed} mode="friend" />
                  </div>
                  <p className="px-1.5 pb-1 pt-2 text-[12px] leading-relaxed text-ink-soft">
                    好友的收藏品陈列只供参观，不能调整位置。回到自己的房间，就可以摆放你收到的友谊纪念品。
                  </p>
                </section>

                {friend.challenge && (
                  <section className="card card-pad" aria-label="好友挑战">
                    <div className="flex items-center gap-2">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-terracotta-soft text-[#8f5e43]">
                        <Target size={20} aria-hidden />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[14.5px] font-bold text-ink">{friend.challenge.title}</h3>
                        <p className="text-[12.5px] text-ink-soft">{friend.challenge.description}</p>
                      </div>
                      <span className="chip chip-terracotta shrink-0">
                        {friend.challenge.progress}/{friend.challenge.target}
                      </span>
                    </div>
                    <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-paper-deep">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-terracotta to-terracotta-deep"
                        initial={{ width: 0 }}
                        animate={{
                          width: `${Math.min(100, Math.round((friend.challenge.progress / Math.max(1, friend.challenge.target)) * 100))}%`,
                        }}
                        transition={{ type: "spring", stiffness: 160, damping: 24 }}
                      />
                    </div>
                    <p className="mt-2 text-[11.5px] text-ink-faint">
                      这是演示用的好友挑战进度，不参与计分，也不会有惩罚。
                    </p>
                  </section>
                )}
              </div>

              {/* 右侧：留言与互赠纪念品 */}
              <aside className="flex min-w-0 flex-col gap-3">
                <section className="card card-pad flex flex-col" aria-label="与好友的留言">
                  <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                    <MessageCircle size={16} className="text-forest" aria-hidden />
                    留言
                    <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[11.5px] font-medium text-ink-soft">
                      {sortedMessages.length}
                    </span>
                  </h3>

                  {loading && <LoadingState label="翻看留言…" />}
                  {!loading && sortedMessages.length === 0 && (
                    <EmptyState
                      compact
                      icon={<MessageCircle size={22} aria-hidden />}
                      title="还没有留言"
                      description="写下第一句问候，或者从下面送出一件友谊纪念品。"
                    />
                  )}

                  {!loading && sortedMessages.length > 0 && (
                    <ul className="mt-3 flex max-h-[420px] flex-col gap-2.5 overflow-y-auto scroll-area pr-0.5">
                      {sortedMessages.map((message) => {
                        const mine = message.from === "me";
                        const gift = message.giftTemplateId
                          ? (giftTemplates.find((t) => t.id === message.giftTemplateId) ??
                            templateById.get(message.giftTemplateId))
                          : undefined;
                        const claimable = !mine && Boolean(gift) && !message.giftClaimed;
                        return (
                          <li key={message.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                            <div
                              className={`max-w-[88%] rounded-2xl px-3 py-2 text-[13px] leading-relaxed ${
                                mine
                                  ? "rounded-br-md bg-forest text-cream"
                                  : "rounded-bl-md bg-paper-deep/80 text-ink"
                              }`}
                            >
                              <p className="whitespace-pre-line break-words">{message.content}</p>

                              {gift && (
                                <div
                                  className={`mt-2 flex items-center gap-2 rounded-xl p-2 ${
                                    mine ? "bg-white/12" : "bg-cream/80"
                                  }`}
                                >
                                  <img
                                    src={gift.imageUrl}
                                    alt=""
                                    aria-hidden
                                    className="h-12 w-12 shrink-0 rounded-xl object-contain"
                                    draggable={false}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <div className={`text-[12.5px] font-semibold ${mine ? "text-cream" : "text-ink"}`}>
                                      {gift.name}
                                    </div>
                                    <div className={`text-[11px] ${mine ? "text-cream/75" : "text-ink-soft"}`}>
                                      {mine
                                        ? "已送出"
                                        : message.giftClaimed
                                          ? "已收下"
                                          : ownedTemplateIds.has(gift.id)
                                            ? "你已拥有这件纪念品"
                                            : "附带友谊纪念品"}
                                    </div>
                                  </div>
                                  {claimable && (
                                    <button
                                      type="button"
                                      className="btn btn-terracotta btn-sm !min-h-[36px] shrink-0 !px-2.5"
                                      disabled={claimingId === message.id}
                                      onClick={() => void handleClaim(message)}
                                    >
                                      {claimingId === message.id ? (
                                        <LoaderCircle size={14} className="animate-spin" aria-hidden />
                                      ) : (
                                        <Gift size={14} aria-hidden />
                                      )}
                                      收下
                                    </button>
                                  )}
                                  {!mine && message.giftClaimed && (
                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest text-white">
                                      <Check size={14} aria-hidden />
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1 px-1 text-[10.5px] text-ink-faint">
                              <span>{formatDateTimeLabel(message.createdAt)}</span>
                              {mine && !gift && (
                                <button
                                  type="button"
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-faint hover:bg-danger-soft hover:text-danger"
                                  onClick={() => void handleDeleteMessage(message)}
                                  aria-label="删除这条留言"
                                  title="删除留言"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <div className="mt-3 flex items-end gap-1.5 border-t border-ink/10 pt-3">
                    <textarea
                      className="input !min-h-[44px] flex-1 resize-none !py-2.5"
                      rows={1}
                      maxLength={200}
                      value={text}
                      placeholder={`给${friend.name}留句话…`}
                      onChange={(event) => setText(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          void handleSend();
                        }
                      }}
                      aria-label="留言内容"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      className="!min-h-[44px] shrink-0"
                      disabled={sending || !text.trim()}
                      onClick={() => void handleSend()}
                    >
                      {sending ? <LoaderCircle size={15} className="animate-spin" aria-hidden /> : <Send size={15} aria-hidden />}
                      发送
                    </Button>
                  </div>
                </section>

                <section className="card card-pad" aria-label="赠送友谊纪念品">
                  <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                    <Gift size={16} className="text-terracotta-deep" aria-hidden />
                    送一件友谊纪念品
                  </h3>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">
                    这是模拟互赠：送出后留言会出现在上方，同时这件纪念品也会进入你的收藏。每件只需拥有一次。
                  </p>
                  <ul className="mt-2.5 flex flex-col gap-1.5">
                    {giftTemplates.map((template) => {
                      const has = ownedTemplateIds.has(template.id);
                      const busy = giftingId === template.id;
                      return (
                        <li
                          key={template.id}
                          className="flex items-center gap-2.5 rounded-2xl bg-paper/70 p-2"
                        >
                          <img
                            src={template.imageUrl}
                            alt=""
                            aria-hidden
                            className="h-12 w-12 shrink-0 rounded-xl object-contain"
                            draggable={false}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[13px] font-semibold text-ink">{template.name}</div>
                            <div className="line-clamp-1 text-[11.5px] text-ink-soft">{template.description}</div>
                          </div>
                          <Button
                            variant={has ? "ghost" : "terracotta"}
                            size="sm"
                            className="shrink-0 !min-h-[38px]"
                            disabled={Boolean(giftingId)}
                            onClick={() => void handleSendGift(template)}
                          >
                            {busy && <LoaderCircle size={14} className="animate-spin" aria-hidden />}
                            {has ? "已拥有 · 再送" : "送出"}
                          </Button>
                        </li>
                      );
                    })}
                    {giftTemplates.length === 0 && (
                      <li className="text-[12.5px] text-ink-faint">没有可赠送的友谊类纪念品。</li>
                    )}
                  </ul>
                </section>
              </aside>
            </div>
          )}
        </div>
      </div>

      {friend && (
        <FriendFormModal open={editOpen} onClose={() => setEditOpen(false)} friend={friend} />
      )}
    </GamePage>
  );
}
