import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronRight, Copy, LoaderCircle, Search, Sparkles, UserPlus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { errorMessage } from "../../domain/errors";
import {
  RECOMMENDED_PLAYERS,
  friendCodeOf,
  friendService,
  type OnlinePlayerPreview,
} from "../../services/friendService";
import { useFriendStore } from "../../stores/useFriendStore";
import { toast } from "../../stores/useUIStore";
import type { Friend } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

type Phase = "idle" | "searching" | "result" | "sending" | "accepted";

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

interface AddFriendModalProps {
  open: boolean;
  onClose: () => void;
  onVisit?: (friend: Friend) => void;
}

/** 添加联机好友（演示版）：好友码查找 / 推荐旅人 / 模拟好友申请，不连接真实服务器 */
export function AddFriendModal({ open, onClose, onVisit }: AddFriendModalProps) {
  const friends = useFriendStore((s) => s.friends);
  const [myCode, setMyCode] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [preview, setPreview] = useState<OnlinePlayerPreview | null>(null);
  const [addedFriend, setAddedFriend] = useState<Friend | null>(null);
  const [hint, setHint] = useState("");
  const runRef = useRef(0);

  useEffect(() => {
    runRef.current += 1;
    if (!open) return;
    const run = runRef.current;
    setCodeInput("");
    setPhase("idle");
    setPreview(null);
    setAddedFriend(null);
    setHint("");
    void friendService
      .getMyFriendCode()
      .then((code) => {
        if (runRef.current === run) setMyCode(code);
      })
      .catch((error) => {
        if (runRef.current === run) setHint(errorMessage(error));
      });
  }, [open]);

  const busy = phase === "searching" || phase === "sending";

  const existingFriend = useMemo(() => {
    if (!preview || !preview.alreadyFriend) return null;
    return friends.find((friend) => friendCodeOf(friend) === preview.code) ?? null;
  }, [friends, preview]);

  const handleSearch = async (raw?: string) => {
    const value = (raw ?? codeInput).trim();
    if (!value) {
      setHint("先输入好友码，或从下面的推荐里挑一位旅人。");
      setPhase("idle");
      return;
    }
    const run = (runRef.current += 1);
    setHint("");
    setPreview(null);
    setAddedFriend(null);
    setCodeInput(value);
    setPhase("searching");
    try {
      // 模拟一次「联机查找」的等待
      await wait(650);
      if (runRef.current !== run) return;
      const result = await friendService.searchOnlinePlayer(value);
      if (runRef.current !== run) return;
      setCodeInput(result.code);
      setPreview(result);
      setPhase("result");
    } catch (error) {
      if (runRef.current !== run) return;
      setHint(errorMessage(error));
      setPhase("idle");
    }
  };

  const handleSend = async () => {
    if (!preview || !preview.player || preview.isSelf || preview.alreadyFriend || phase === "sending") return;
    const run = (runRef.current += 1);
    setHint("");
    setPhase("sending");
    try {
      // 模拟「等待对方通过」；演示版会自动通过
      await wait(1100);
      if (runRef.current !== run) return;
      const friend = await friendService.addOnlineFriend(preview.code);
      await useFriendStore.getState().loadFriends();
      if (runRef.current !== run) return;
      setAddedFriend(friend);
      setPhase("accepted");
      toast.success(`「${friend.name}」通过了你的好友申请`);
    } catch (error) {
      if (runRef.current !== run) return;
      toast.error(errorMessage(error));
      setPhase("result");
    }
  };

  const handleReset = () => {
    runRef.current += 1;
    setPhase("idle");
    setPreview(null);
    setAddedFriend(null);
    setHint("");
    setCodeInput("");
  };

  const handleCopy = async () => {
    if (!myCode) return;
    try {
      await navigator.clipboard.writeText(myCode);
      toast.success("好友码已复制");
    } catch {
      toast.info(`我的好友码是 ${myCode}`);
    }
  };

  const handleVisit = (friend: Friend) => {
    onClose();
    onVisit?.(friend);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="添加好友"
      subtitle="输入好友码，或从推荐里挑一位旅人。演示版不连接真实服务器，申请会在本地自动通过。"
      size="md"
      footer={
        phase === "accepted" && addedFriend ? (
          <>
            <Button variant="ghost" size="sm" onClick={handleReset}>
              继续添加
            </Button>
            <Button variant="primary" size="sm" onClick={() => handleVisit(addedFriend)}>
              <Sparkles size={14} aria-hidden />
              去 TA 的小屋
            </Button>
          </>
        ) : (
          <Button variant="ghost" size="sm" onClick={onClose}>
            关闭
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-3 pt-1">
        <div className="rounded-2xl border border-dashed border-ink/15 bg-paper/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[12px] font-semibold text-ink-soft">我的好友码</div>
              <div className="mt-0.5 flex items-center gap-2 font-mono text-[21px] font-bold tracking-[0.12em] text-ink">
                {myCode || "…"}
                <span className="chip chip-sage !text-[10px]">演示版</span>
              </div>
            </div>
            <Button variant="soft" size="sm" disabled={!myCode} onClick={() => void handleCopy()}>
              <Copy size={14} aria-hidden />
              复制
            </Button>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-faint">
            把这个码发给朋友，对方在「添加好友」里输入就能找到你。
          </p>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleSearch();
          }}
        >
          <label className="field-label" htmlFor="friend-code-input">
            通过好友码添加
          </label>
          <div className="flex gap-1.5">
            <input
              id="friend-code-input"
              className="input flex-1 font-mono uppercase tracking-[0.08em]"
              value={codeInput}
              maxLength={12}
              autoComplete="off"
              placeholder="例如 MW-7K3Q"
              disabled={busy}
              onChange={(event) => {
                setCodeInput(event.target.value.toUpperCase());
                setHint("");
                if (phase !== "idle") {
                  runRef.current += 1;
                  setPhase("idle");
                  setPreview(null);
                  setAddedFriend(null);
                }
              }}
            />
            <Button
              variant="primary"
              size="sm"
              type="submit"
              className="!min-h-[44px] shrink-0"
              disabled={busy || !codeInput.trim()}
            >
              {phase === "searching" ? (
                <LoaderCircle size={15} className="animate-spin" aria-hidden />
              ) : (
                <Search size={15} aria-hidden />
              )}
              查找
            </Button>
          </div>
          <p className="field-hint">演示版里任意 4 位好友码都会模拟找到一位旅人。</p>
        </form>

        {hint && (
          <p className="rounded-xl bg-danger-soft/70 px-3 py-2 text-[12px] text-danger" role="alert">
            {hint}
          </p>
        )}

        <AnimatePresence mode="wait">
          {phase === "searching" && (
            <motion.div
              key="searching"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2 rounded-2xl bg-paper/60 px-3 py-3 text-[12.5px] text-ink-soft"
            >
              <LoaderCircle size={15} className="animate-spin" aria-hidden />
              正在循着好友码找人…
            </motion.div>
          )}

          {preview && (phase === "result" || phase === "sending") && (
            <motion.div
              key={preview.code}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl border border-ink/10 bg-white/70 p-3"
            >
              {preview.isSelf ? (
                <p className="text-[12.5px] leading-relaxed text-ink-soft">
                  这是你自己的好友码。把它发给朋友，等对方来加你吧。
                </p>
              ) : preview.player ? (
                <>
                  <div className="flex items-start gap-3">
                    <span
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[24px] shadow-inner"
                      style={{ background: `${preview.player.avatarColor}40` }}
                      aria-hidden
                    >
                      {preview.player.avatarEmoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-serif text-[16px] font-bold text-ink">{preview.player.name}</span>
                        <span className="font-mono text-[11px] text-ink-faint">{preview.player.code}</span>
                        {preview.alreadyFriend ? (
                          <span className="chip chip-sage">已是好友</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-forest-deep">
                            <span className="h-1.5 w-1.5 rounded-full bg-forest" aria-hidden />
                            在线
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[12px] text-ink-soft">{preview.player.statusText}</div>
                      <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">{preview.player.bio}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {preview.player.interests.map((interest) => (
                          <span key={interest} className="chip chip-outline">
                            {interest}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    {preview.alreadyFriend ? (
                      existingFriend ? (
                        <Button variant="soft" size="sm" onClick={() => handleVisit(existingFriend)}>
                          去 TA 的小屋
                        </Button>
                      ) : null
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        className="!min-h-[38px]"
                        disabled={phase === "sending"}
                        onClick={() => void handleSend()}
                      >
                        {phase === "sending" ? (
                          <>
                            <LoaderCircle size={14} className="animate-spin" aria-hidden />
                            等待对方通过…
                          </>
                        ) : (
                          <>
                            <UserPlus size={14} aria-hidden />
                            发送好友申请
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </>
              ) : null}
            </motion.div>
          )}

          {phase === "accepted" && addedFriend && (
            <motion.div
              key="accepted"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl border border-forest/20 bg-sage-soft/60 p-4 text-center"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-forest text-cream">
                <Check size={22} aria-hidden />
              </div>
              <div className="mt-2 font-serif text-[17px] font-bold text-ink">
                「{addedFriend.name}」通过了你的好友申请
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">
                TA 已经出现在你的好友列表里，可以一起去自习室、互赠纪念品，或者去串门。
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {phase !== "accepted" && (
          <div className="mt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold text-ink">推荐旅人</span>
              <span className="text-[10.5px] text-ink-faint">正在小屋附近 · 演示推荐</span>
            </div>
            <ul className="mt-1.5 flex flex-col gap-1.5">
              {RECOMMENDED_PLAYERS.map((player) => {
                const already = friends.some((friend) => friendCodeOf(friend) === player.code);
                return (
                  <li key={player.code}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSearch(player.code)}
                      className="flex w-full items-center gap-2.5 rounded-2xl border border-ink/10 bg-paper/60 p-2 text-left transition hover:bg-paper disabled:opacity-60"
                      aria-label={`查看旅人 ${player.name}（${player.code}）`}
                    >
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[19px]"
                        style={{ background: `${player.avatarColor}40` }}
                        aria-hidden
                      >
                        {player.avatarEmoji}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[13.5px] font-bold text-ink">{player.name}</span>
                          <span className="font-mono text-[10.5px] text-ink-faint">{player.code}</span>
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-forest-deep">
                            <span className="h-1.5 w-1.5 rounded-full bg-forest" aria-hidden />
                            在线
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-[11.5px] text-ink-soft">{player.statusText}</span>
                      </span>
                      <span className="shrink-0 text-[11.5px] font-semibold text-forest-deep">
                        {already ? "已是好友" : "查看"}
                      </span>
                      <ChevronRight size={14} className="shrink-0 text-ink-faint" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-faint">
              演示模式：好友码、在线状态和「对方通过」都是本机模拟，不会真的联机，也不需要注册账号。
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
