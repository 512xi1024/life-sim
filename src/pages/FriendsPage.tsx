import { motion } from "framer-motion";
import { ChevronRight, Gift, Home, Sparkles, UserPlus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GamePage } from "../components/layout/GamePage";
import { EmptyState, ErrorState, LoadingState } from "../components/common/States";
import { AddFriendModal } from "../components/friends/AddFriendModal";
import { friendCodeOf, isFriendOnline } from "../services/friendService";
import { useFriendStore } from "../stores/useFriendStore";
import { useCollectionStore } from "../stores/useCollectionStore";

export function FriendsPage() {
  const navigate = useNavigate();
  const friends = useFriendStore((s) => s.friends);
  const loading = useFriendStore((s) => s.loading);
  const error = useFriendStore((s) => s.error);
  const templates = useCollectionStore((s) => s.templates);
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    void useFriendStore.getState().loadFriends();
    if (useCollectionStore.getState().templates.length === 0) {
      void useCollectionStore.getState().refreshOwned();
    }
  }, []);

  const templateName = (id: string) => templates.find((t) => t.id === id)?.name ?? "纪念品";

  return (
    <GamePage
      tone="#f3d5e6"
      icon="/ui/home/friends.webp"
      title="好友与拜访"
      subtitle="输入好友码或从推荐里添加联机好友，一起互赠纪念品、参观房间吧"
      actions={
        <button type="button" className="qp-btn yellow" onClick={() => setAddOpen(true)}>
          <UserPlus size={17} aria-hidden />
          添加好友
        </button>
      }
    >
      <div className="qp-scroll gp-scroll">
        <div className="gp-inner">
          <div className="card card-pad mb-3 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sage-soft text-forest-deep">
              <Users size={22} aria-hidden />
            </div>
            <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-ink-soft">
              点击右上角「添加好友」，输入好友码或从推荐旅人里挑一位，对方通过后就会出现在好友列表里。
              这是演示版：好友码、在线状态和「对方通过」都在本机模拟，不需要联网或注册账号。
              好友也能随时编辑或删除；去好友家串门可以看到对方房间的布置，收下或送出友谊类纪念品都会存进你的收藏图鉴。
            </p>
          </div>

          {loading && friends.length === 0 && <LoadingState label="看看谁在家…" />}
          {!loading && error && friends.length === 0 && (
            <ErrorState message={error} onRetry={() => void useFriendStore.getState().loadFriends()} />
          )}
          {!loading && !error && friends.length === 0 && (
            <div className="card">
              <EmptyState
                icon={<Users size={24} aria-hidden />}
                title="还没有好友"
                description="点击右上角「添加好友」，输入好友码或从推荐里挑一位旅人吧。"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2 xl:grid-cols-3">
            {friends.map((friend) => (
              <motion.button
                key={friend.id}
                type="button"
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.985 }}
                transition={{ type: "spring", stiffness: 360, damping: 28 }}
                onClick={() => navigate(`/friends/${friend.id}`)}
                className="card card-pad flex min-h-[180px] w-full flex-col text-left focus-visible:outline-2 focus-visible:outline-forest"
                aria-label={`拜访好友：${friend.name}`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[26px] shadow-inner"
                    style={{ background: `${friend.avatarColor}40` }}
                    aria-hidden
                  >
                    {friend.avatarEmoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-serif text-[18px] font-bold text-ink">{friend.name}</span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          friend.custom ? "bg-sage-soft text-forest-deep" : "bg-paper-deep/80 text-ink-soft"
                        }`}
                      >
                        {friend.custom ? <Sparkles size={10} aria-hidden /> : <Home size={10} aria-hidden />}
                        {friend.custom ? "联机好友" : "演示好友"}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          isFriendOnline(friend) ? "bg-forest" : "bg-ink-faint/50"
                        }`}
                        aria-hidden
                      />
                      <span className="truncate text-[11.5px] text-ink-faint">
                        {isFriendOnline(friend) ? "在线" : "离线"} · {friendCodeOf(friend)}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-ink-soft">{friend.statusText}</span>
                  </span>
                </div>

                <p className="mt-2.5 line-clamp-2 text-[13px] leading-relaxed text-ink-soft">{friend.bio}</p>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {friend.interests.slice(0, 3).map((interest) => (
                    <span key={interest} className="chip chip-outline">
                      {interest}
                    </span>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11.5px] text-ink-faint">
                  <span className="inline-flex items-center gap-1 rounded-full bg-paper-deep/70 px-2 py-0.5">
                    <Sparkles size={11} aria-hidden />
                    {friend.roomItems.length} 件陈列
                  </span>
                  {friend.challenge && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-terracotta-soft px-2 py-0.5 text-[#8f5e43]">
                      <Gift size={11} aria-hidden />
                      挑战 {friend.challenge.progress}/{friend.challenge.target}
                    </span>
                  )}
                  <span className="ml-auto inline-flex items-center gap-0.5 font-semibold text-forest-deep">
                    去串门
                    <ChevronRight size={14} aria-hidden />
                  </span>
                </div>

                {friend.roomItems.length > 0 && (
                  <span className="mt-2 line-clamp-1 text-[11px] text-ink-faint">
                    房间里有：{friend.roomItems.map((item) => templateName(item.templateId)).join("、")}
                  </span>
                )}
              </motion.button>
            ))}
          </div>
        </div>
      </div>

      <AddFriendModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onVisit={(friend) => navigate(`/friends/${friend.id}`)}
      />
    </GamePage>
  );
}
