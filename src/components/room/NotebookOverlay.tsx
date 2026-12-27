import { useCallback, useEffect, useState } from "react";
import { Feather, Trash2 } from "lucide-react";
import { Modal } from "../common/Modal";
import { Button } from "../common/Button";
import { noteService } from "../../services/noteService";
import { confirmAction, toast } from "../../stores/useUIStore";
import { AppError } from "../../domain/errors";
import { cx } from "../../utils/cx";
import type { Note } from "../../types";

const NOTE_TEXT_MAX = 10000;

function noteTitle(note: Note): string {
  return note.title?.trim() || note.content.trim().split("\n")[0]?.slice(0, 18) || "无题";
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

/**
 * 桌上的笔记本：点击后以「摊开的书」形式交互——
 * 左页是写过的笔记列表，右页是编辑区，像真的翻开本子一样。
 */
export function NotebookOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [contentInvalid, setContentInvalid] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setNotes(await noteService.listNotes());
    } catch {
      toast.error("翻开手账失败了");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const selectNote = (note: Note) => {
    setSelectedId(note.id);
    setDraftTitle(note.title ?? "");
    setDraftContent(note.content);
    setContentInvalid(false);
  };

  const newPage = () => {
    setSelectedId(null);
    setDraftTitle("");
    setDraftContent("");
    setContentInvalid(false);
  };

  const save = async () => {
    const title = draftTitle.trim();
    const content = draftContent.trim();
    if (!content) {
      toast.info(
        title ? "正文还空着，写几句再夹进本子吧" : "这一页还空着，写点什么再保存吧",
      );
      setContentInvalid(true);
      return;
    }
    setContentInvalid(false);
    setSaving(true);
    try {
      if (selectedId) {
        const updated = await noteService.updateNote(selectedId, { title: title || undefined, content });
        setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      } else {
        const created = await noteService.createNote({ title: title || undefined, content });
        setNotes((prev) => [created, ...prev]);
        setSelectedId(created.id);
      }
      toast.success("已收进手账");
    } catch (error) {
      if (error instanceof AppError && error.code === "VALIDATION_ERROR") {
        toast.error(error.message);
      } else {
        toast.error("保存失败了，再试一次");
      }
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!selectedId) return;
    const current = notes.find((n) => n.id === selectedId);
    const ok = await confirmAction({
      title: "撕掉这一页？",
      message: `「${current ? noteTitle(current) : "这一页"}」撕掉之后就找不回来了。`,
      confirmLabel: "撕掉",
      cancelLabel: "留着",
      danger: true,
    });
    if (!ok) return;
    try {
      await noteService.deleteNote(selectedId);
      setNotes((prev) => prev.filter((n) => n.id !== selectedId));
      newPage();
      toast.success("撕掉了这一页");
    } catch {
      toast.error("删除失败了");
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="随笔手账"
      subtitle="想到什么，就写一页"
      size="xl"
      className="notebook-modal"
    >
      <div className="book-spread">
        <div className="book-page book-page--left">
          <div className="book-page-head">
            <span className="book-page-title">写过的页</span>
            <button type="button" className="book-new" onClick={newPage}>
              <Feather size={13} />
              新的一页
            </button>
          </div>
          <div className="book-list scroll-area">
            {loading && <p className="book-list-empty">正在翻开…</p>}
            {!loading && notes.length === 0 && (
              <p className="book-list-empty">
                还没有笔记。
                <br />
                点「新的一页」开始写吧。
              </p>
            )}
            {notes.map((note) => (
              <button
                key={note.id}
                type="button"
                className={cx("book-list-item", selectedId === note.id && "is-active")}
                onClick={() => selectNote(note)}
              >
                <span className="book-list-title">{noteTitle(note)}</span>
                <span className="book-list-date">{formatDate(note.createdAt)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="book-page book-page--right">
          <input
            className="book-title-input"
            placeholder="给这一页起个名字…"
            value={draftTitle}
            maxLength={40}
            onChange={(e) => setDraftTitle(e.target.value)}
          />
          <textarea
            id="book-textarea"
            className={cx("book-textarea paper-lines", contentInvalid && "is-invalid")}
            placeholder="今天想记点什么？"
            value={draftContent}
            maxLength={NOTE_TEXT_MAX}
            aria-invalid={contentInvalid || undefined}
            aria-describedby="book-count"
            onChange={(e) => {
              setDraftContent(e.target.value);
              if (contentInvalid) setContentInvalid(false);
            }}
          />
          <div className="book-actions">
            <span
              id="book-count"
              className={cx("book-count", draftContent.length > NOTE_TEXT_MAX * 0.95 && "is-near")}
            >
              {draftContent.length} / {NOTE_TEXT_MAX}
            </span>
            <div className="book-actions-btns">
              <Button variant="ghost" size="sm" onClick={remove} disabled={!selectedId}>
                <Trash2 size={14} />
                撕掉
              </Button>
              <Button variant="primary" size="sm" onClick={save} disabled={saving}>
                {saving ? "收着…" : selectedId ? "保存这页" : "夹进本子"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}