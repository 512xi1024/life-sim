import { useEffect, useState } from "react";
import { errorMessage } from "../../domain/errors";
import {
  FRIEND_AVATAR_COLORS as COLORS,
  FRIEND_AVATAR_EMOJIS as EMOJIS,
  friendService,
} from "../../services/friendService";
import { useFriendStore } from "../../stores/useFriendStore";
import { toast } from "../../stores/useUIStore";
import type { Friend } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

export const FRIEND_AVATAR_EMOJIS = EMOJIS;
export const FRIEND_AVATAR_COLORS = COLORS;

interface FriendFormModalProps {
  open: boolean;
  /** 要编辑的好友；联机添加请用 AddFriendModal */
  friend: Friend | null;
  onClose: () => void;
  onSaved?: (friend: Friend) => void;
}

/** 编辑好友资料：昵称、头像、状态、简介与兴趣标签 */
export function FriendFormModal({ open, friend, onClose, onSaved }: FriendFormModalProps) {
  const friends = useFriendStore((s) => s.friends);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🙂");
  const [color, setColor] = useState(COLORS[0]);
  const [statusText, setStatusText] = useState("");
  const [bio, setBio] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [interestDraft, setInterestDraft] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !friend) return;
    setName(friend.name);
    setEmoji(friend.avatarEmoji);
    setColor(friend.avatarColor);
    setStatusText(friend.statusText);
    setBio(friend.bio);
    setInterests(friend.interests);
    setInterestDraft("");
  }, [open, friend]);

  const formId = "friend-edit-form";
  const previewEmoji = emoji.trim() || friend?.avatarEmoji || "🙂";
  const canSave = name.trim().length > 0 && !saving;

  const addInterest = () => {
    const value = interestDraft.trim().replace(/^#/, "");
    if (!value) return;
    if (interests.includes(value)) {
      setInterestDraft("");
      return;
    }
    if (interests.length >= 6) {
      toast.error("兴趣最多 6 个");
      return;
    }
    if (value.length > 8) {
      toast.error("单个兴趣最多 8 个字");
      return;
    }
    setInterests((prev) => [...prev, value]);
    setInterestDraft("");
  };

  const handleSubmit = async () => {
    if (!friend || saving) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("先给好友起个名字吧");
      return;
    }
    if (trimmedName.length > 12) {
      toast.error("昵称最多 12 个字");
      return;
    }
    if (emoji.trim().length > 4) {
      toast.error("头像 emoji 最多 4 个字符");
      return;
    }
    if (statusText.trim().length > 24) {
      toast.error("状态最多 24 个字");
      return;
    }
    if (bio.trim().length > 80) {
      toast.error("简介最多 80 个字");
      return;
    }
    if (interests.length > 6) {
      toast.error("兴趣最多 6 个");
      return;
    }
    if (friends.some((item) => item.id !== friend.id && item.name === trimmedName)) {
      toast.error(`已经有一位叫「${trimmedName}」的好友了`);
      return;
    }
    setSaving(true);
    try {
      const updated = await friendService.updateFriend(friend.id, {
        name: trimmedName,
        avatarEmoji: emoji.trim() || "🙂",
        avatarColor: color,
        statusText: statusText.trim(),
        bio: bio.trim(),
        interests,
      });
      await useFriendStore.getState().loadFriends();
      toast.success(`已更新「${updated.name}」的资料`);
      onSaved?.(updated);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="编辑好友资料"
      subtitle="修改昵称、头像、状态或兴趣标签。"
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" size="sm" type="submit" form={formId} disabled={!canSave}>
            {saving ? "保存中…" : "保存"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-3 pt-1"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <div className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-paper/60 p-3">
          <span
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[28px] shadow-inner"
            style={{
              background: `linear-gradient(135deg, ${friend?.avatarColor ?? color}55, ${color}80)`,
            }}
            aria-hidden
          >
            {previewEmoji}
          </span>
          <div className="min-w-0">
            <div className="font-serif text-[16px] font-bold text-ink">
              {name.trim() || "好友昵称"}
            </div>
            <div className="mt-0.5 truncate text-[12px] text-ink-soft">
              {statusText.trim() || "今天也在慢慢生活"}
            </div>
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="friend-name">
            昵称
          </label>
          <input
            id="friend-name"
            className="input"
            value={name}
            maxLength={12}
            placeholder="给好友起个名字"
            onChange={(event) => setName(event.target.value)}
          />
          <p className="field-hint">最多 12 个字，不能和已有好友重名。</p>
        </div>

        <div>
          <div className="field-label">头像 emoji</div>
          <div className="flex flex-wrap gap-1.5">
            {EMOJIS.map((item) => (
              <button
                key={item}
                type="button"
                aria-label={`选择头像 ${item}`}
                aria-pressed={emoji === item}
                onClick={() => setEmoji(item)}
                className={`flex h-8 w-8 items-center justify-center rounded-xl border text-[17px] transition ${
                  emoji === item
                    ? "border-forest bg-sage-soft"
                    : "border-ink/10 bg-paper/60 hover:bg-paper"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <input
              id="friend-emoji-custom"
              className="input !w-24 !py-1.5 text-center text-[16px]"
              value={emoji}
              maxLength={4}
              aria-label="自定义头像 emoji"
              placeholder="自定义"
              onChange={(event) => setEmoji(event.target.value)}
            />
            <span className="text-[11.5px] text-ink-faint">也可以直接输入任意 emoji</span>
          </div>
        </div>

        <div>
          <div className="field-label">头像底色</div>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((item) => (
              <button
                key={item}
                type="button"
                aria-label={`选择底色 ${item}`}
                aria-pressed={color === item}
                onClick={() => setColor(item)}
                className={`h-8 w-8 rounded-full border-2 transition ${
                  color === item ? "scale-110 border-forest" : "border-white/80"
                }`}
                style={{ background: `linear-gradient(135deg, ${item}55, ${item}aa)` }}
              />
            ))}
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="friend-status">
            当前状态
          </label>
          <input
            id="friend-status"
            className="input"
            value={statusText}
            maxLength={24}
            placeholder="例如：在自习室画画 / 刚泡好一杯茶"
            onChange={(event) => setStatusText(event.target.value)}
          />
          <p className="field-hint">留空时显示「今天也在慢慢生活」。</p>
        </div>

        <div>
          <label className="field-label" htmlFor="friend-bio">
            简介
          </label>
          <textarea
            id="friend-bio"
            className="input min-h-[64px] resize-none"
            value={bio}
            maxLength={80}
            rows={2}
            placeholder="一句话介绍 TA 的日常"
            onChange={(event) => setBio(event.target.value)}
          />
          <p className="field-hint">{bio.trim().length} / 80</p>
        </div>

        <div>
          <div className="field-label">兴趣标签</div>
          <div className="flex flex-wrap gap-1.5">
            {interests.map((item) => (
              <span key={item} className="chip chip-outline inline-flex items-center gap-1">
                {item}
                <button
                  type="button"
                  aria-label={`移除兴趣 ${item}`}
                  className="text-ink-faint transition hover:text-danger"
                  onClick={() => setInterests((prev) => prev.filter((x) => x !== item))}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="mt-1.5 flex gap-1.5">
            <input
              id="friend-interest"
              className="input flex-1"
              value={interestDraft}
              maxLength={10}
              placeholder="输入兴趣，回车添加"
              onChange={(event) => setInterestDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === "," || event.key === "，") {
                  event.preventDefault();
                  addInterest();
                }
              }}
            />
            <Button variant="soft" size="sm" onClick={addInterest} disabled={!interestDraft.trim() || interests.length >= 6}>
              添加
            </Button>
          </div>
          <p className="field-hint">最多 6 个标签，按回车或逗号快速添加。</p>
        </div>
      </form>
    </Modal>
  );
}
