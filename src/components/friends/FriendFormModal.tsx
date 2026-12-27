import { LoaderCircle, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { errorMessage } from "../../domain/errors";
import type { FriendInput } from "../../domain/schemas";
import { useFriendStore } from "../../stores/useFriendStore";
import { toast } from "../../stores/useUIStore";
import type { Friend } from "../../types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

export const FRIEND_AVATAR_EMOJIS = [
  "🌻",
  "🌿",
  "🛶",
  "🍀",
  "🐱",
  "🐰",
  "🦊",
  "🐻",
  "🌙",
  "✨",
  "🍓",
  "☕",
  "🎨",
  "📚",
  "🎧",
  "🌱",
];

export const FRIEND_AVATAR_COLORS = [
  "#D8A68B",
  "#8C9BB5",
  "#A8B99D",
  "#D9B25F",
  "#B98B7A",
  "#8FA3B0",
  "#C58BA6",
  "#7FA8A0",
];

const MAX_INTERESTS = 8;
const INTEREST_SPLIT = /[,，、;；\n]/;

/** 把输入框里的一串兴趣（逗号/顿号分隔）合并进已有标签，返回问题提示 */
function mergeInterests(base: string[], raw: string): { tags: string[]; problem: string | null } {
  const tags = [...base];
  let problem: string | null = null;
  const parts = raw
    .split(INTEREST_SPLIT)
    .map((part) => part.trim())
    .filter(Boolean);
  for (const part of parts) {
    if (part.length > 16) {
      problem = "单个兴趣标签不能超过 16 个字符";
      continue;
    }
    if (tags.includes(part)) continue;
    if (tags.length >= MAX_INTERESTS) {
      problem = `兴趣标签最多 ${MAX_INTERESTS} 个`;
      break;
    }
    tags.push(part);
  }
  return { tags, problem };
}

interface FriendFormModalProps {
  open: boolean;
  onClose: () => void;
  /** 传入则编辑，不传则新增 */
  friend?: Friend | null;
  onSaved?: (friend: Friend) => void;
}

/** 添加 / 编辑好友资料（本地好友，不联网） */
export function FriendFormModal({ open, onClose, friend, onSaved }: FriendFormModalProps) {
  const editing = Boolean(friend);
  const [name, setName] = useState("");
  const [avatarEmoji, setAvatarEmoji] = useState(FRIEND_AVATAR_EMOJIS[0]);
  const [avatarColor, setAvatarColor] = useState(FRIEND_AVATAR_COLORS[0]);
  const [statusText, setStatusText] = useState("");
  const [bio, setBio] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [interestDraft, setInterestDraft] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(friend?.name ?? "");
    setAvatarEmoji(friend?.avatarEmoji ?? FRIEND_AVATAR_EMOJIS[0]);
    setAvatarColor(friend?.avatarColor ?? FRIEND_AVATAR_COLORS[0]);
    setStatusText(friend?.statusText ?? "");
    setBio(friend?.bio ?? "");
    setInterests(friend?.interests ?? []);
    setInterestDraft("");
    setSaving(false);
  }, [open, friend]);

  const addInterests = (raw: string) => {
    if (!raw.trim()) return;
    const { tags, problem } = mergeInterests(interests, raw);
    setInterests(tags);
    setInterestDraft("");
    if (problem) toast.error(problem);
  };

  const handleSubmit = async () => {
    if (saving) return;
    if (!name.trim()) {
      toast.error("请填写好友昵称");
      return;
    }
    const merged = mergeInterests(interests, interestDraft);
    if (merged.problem) {
      setInterests(merged.tags);
      setInterestDraft("");
      toast.error(merged.problem);
      return;
    }
    const payload: FriendInput = {
      name: name.trim(),
      avatarEmoji: avatarEmoji.trim() || FRIEND_AVATAR_EMOJIS[0],
      avatarColor: /^#[0-9a-fA-F]{6}$/.test(avatarColor) ? avatarColor : FRIEND_AVATAR_COLORS[0],
      statusText: statusText.trim(),
      bio: bio.trim(),
      interests: merged.tags,
    };
    setSaving(true);
    try {
      if (friend) {
        const updated = await useFriendStore.getState().updateFriend(friend.id, payload);
        toast.success(`「${updated.name}」的资料已更新`);
        onSaved?.(updated);
      } else {
        const created = await useFriendStore.getState().createFriend(payload);
        toast.success(`「${created.name}」已经成为你的好友啦`);
        onSaved?.(created);
      }
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const validColor = /^#[0-9a-fA-F]{6}$/.test(avatarColor) ? avatarColor : FRIEND_AVATAR_COLORS[0];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `编辑 ${friend?.name ?? "好友"}` : "添加好友"}
      subtitle={editing ? "修改昵称、头像和介绍不会影响留言与纪念品。" : "写下一位新朋友。资料只保存在这台设备上，不用联网。"}
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button variant="primary" size="sm" onClick={() => void handleSubmit()} disabled={saving}>
            {saving && <LoaderCircle size={15} className="animate-spin" aria-hidden />}
            {editing ? "保存修改" : "添加好友"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 pt-1">
        <div className="flex items-center gap-3 rounded-2xl bg-paper/70 p-3">
          <span
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-[28px] shadow-inner"
            style={{ background: `${validColor}40` }}
            aria-hidden
          >
            {avatarEmoji || "🌻"}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate font-serif text-[17px] font-bold text-ink">{name.trim() || "新朋友"}</div>
            <div className="truncate text-[12px] text-ink-soft">{statusText.trim() || "今天也在慢慢生活"}</div>
            {interests.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {interests.slice(0, 4).map((tag) => (
                  <span key={tag} className="chip chip-outline">
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
          {!editing && <span className="chip chip-sage shrink-0">我的好友</span>}
        </div>

        <div>
          <label className="field-label" htmlFor="friend-name">
            昵称 *
          </label>
          <input
            id="friend-name"
            className="input"
            value={name}
            maxLength={24}
            autoFocus
            placeholder="例如：阿青、楼下的小猫…"
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div>
          <span className="field-label">头像表情</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {FRIEND_AVATAR_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={`chip chip-btn h-9 w-9 justify-center !px-0 !py-0 text-[18px] leading-none ${
                  avatarEmoji === emoji ? "selected" : ""
                }`}
                aria-pressed={avatarEmoji === emoji}
                aria-label={`选择头像 ${emoji}`}
                onClick={() => setAvatarEmoji(emoji)}
              >
                <span aria-hidden>{emoji}</span>
              </button>
            ))}
            <input
              className="input !min-h-[38px] !w-[76px] !px-2 text-center text-[18px]"
              value={avatarEmoji}
              maxLength={8}
              aria-label="自定义头像表情"
              placeholder="自定义"
              onChange={(event) => setAvatarEmoji(event.target.value)}
            />
          </div>
          <p className="field-hint">可以从上面挑选，也可以自己输入一个表情。</p>
        </div>

        <div>
          <span className="field-label">头像配色</span>
          <div className="flex flex-wrap items-center gap-2">
            {FRIEND_AVATAR_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`选择颜色 ${color}`}
                aria-pressed={validColor.toLowerCase() === color.toLowerCase()}
                className={`h-8 w-8 rounded-full border-2 transition ${
                  validColor.toLowerCase() === color.toLowerCase()
                    ? "border-forest ring-2 ring-sage/50"
                    : "border-white/80"
                }`}
                style={{ background: color }}
                onClick={() => setAvatarColor(color)}
              />
            ))}
            <label
              className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-ink/25 bg-white/60 text-[16px] text-ink-soft"
              title="自定义颜色"
            >
              <span aria-hidden>+</span>
              <input
                type="color"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                value={validColor}
                aria-label="自定义头像颜色"
                onChange={(event) => setAvatarColor(event.target.value.toUpperCase())}
              />
            </label>
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="friend-status">
            状态
          </label>
          <input
            id="friend-status"
            className="input"
            value={statusText}
            maxLength={40}
            placeholder="今天也在慢慢生活"
            onChange={(event) => setStatusText(event.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="friend-bio">
            简介
          </label>
          <textarea
            id="friend-bio"
            className="input !min-h-[76px]"
            rows={2}
            value={bio}
            maxLength={200}
            placeholder="说说 TA 的爱好、最近在做的事…"
            onChange={(event) => setBio(event.target.value)}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="friend-interest">
            兴趣标签
          </label>
          {interests.length > 0 && (
            <div className="mb-1.5 flex flex-wrap gap-1.5">
              {interests.map((tag) => (
                <span key={tag} className="chip chip-sage">
                  {tag}
                  <button
                    type="button"
                    className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-forest/15"
                    aria-label={`移除兴趣 ${tag}`}
                    onClick={() => setInterests((prev) => prev.filter((item) => item !== tag))}
                  >
                    <X size={11} aria-hidden />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-1.5">
            <input
              id="friend-interest"
              className="input !min-h-[40px] flex-1"
              value={interestDraft}
              maxLength={16}
              placeholder="如：烘焙、阅读（回车或逗号添加）"
              onChange={(event) => setInterestDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === "," || event.key === "，") {
                  event.preventDefault();
                  addInterests(interestDraft);
                }
              }}
            />
            <Button
              variant="soft"
              size="sm"
              className="!min-h-[40px] shrink-0"
              disabled={!interestDraft.trim() || interests.length >= MAX_INTERESTS}
              onClick={() => addInterests(interestDraft)}
            >
              <Plus size={14} aria-hidden />
              添加
            </Button>
          </div>
          <p className="field-hint">最多 8 个标签，每个不超过 16 个字。</p>
        </div>
      </div>
    </Modal>
  );
}
