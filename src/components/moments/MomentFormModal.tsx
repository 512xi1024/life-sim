import { LoaderCircle, MapPin, Smile } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { errorMessage } from "../../domain/errors";
import { momentService, type MomentEntry } from "../../services/momentService";
import { useMomentStore } from "../../stores/useMomentStore";
import { useProjectStore } from "../../stores/useProjectStore";
import { toast } from "../../stores/useUIStore";
import { MOOD_OPTIONS, type Moment } from "../../types";
import { Button } from "../common/Button";
import { ImageUploader } from "../common/ImageUploader";
import { Modal } from "../common/Modal";
import { TagSelector } from "../common/TagSelector";

interface MomentFormModalProps {
  open: boolean;
  onClose: () => void;
  /** 传入 entry 表示编辑已有记录；为空表示新建 */
  entry?: MomentEntry | null;
  onSaved?: (moment: Moment) => void;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return toLocalDateTimeInput(new Date().toISOString());
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * 生活瞬间表单（新建 / 编辑共用）。
 * 图片上传后先存入 files 表；只有保存记录时才建立 momentImages 关联。
 * 取消或移除「本次新上传」的图片时立即清理未被引用的 Blob。
 */
export function MomentFormModal({ open, onClose, entry, onSaved }: MomentFormModalProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [mood, setMood] = useState("");
  const [location, setLocation] = useState("");
  const [createdAtLocal, setCreatedAtLocal] = useState("");
  const [tagNames, setTagNames] = useState<string[]>([]);
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [fileIds, setFileIds] = useState<string[]>([]);
  const [pendingFileIds, setPendingFileIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const tags = useMomentStore((s) => s.tags);
  const projects = useProjectStore((s) => s.projects);
  const tagSuggestions = useMemo(() => tags.map((t) => t.name), [tags]);

  useEffect(() => {
    if (!open) return;
    setTitle(entry?.moment.title ?? "");
    setContent(entry?.moment.content ?? "");
    setMood(entry?.moment.mood ?? "");
    setLocation(entry?.moment.location ?? "");
    setCreatedAtLocal(
      entry ? toLocalDateTimeInput(entry.moment.createdAt) : toLocalDateTimeInput(new Date().toISOString()),
    );
    setTagNames(entry?.tags.map((t) => t.name) ?? []);
    setProjectIds(entry?.projectIds ?? []);
    setFileIds(entry?.images.slice().sort((a, b) => a.sortOrder - b.sortOrder).map((img) => img.fileId) ?? []);
    setPendingFileIds([]);
    setSaving(false);
    void useMomentStore.getState().refreshTags();
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
  }, [open, entry]);

  const cleanupPendingFiles = async (ids: string[]) => {
    for (const id of ids) {
      try {
        await momentService.deleteImage(id);
      } catch {
        // 文件可能已被引用或已删除，忽略清理失败
      }
    }
  };

  const handleClose = () => {
    const pending = pendingFileIds;
    setPendingFileIds([]);
    if (pending.length) void cleanupPendingFiles(pending);
    onClose();
  };

  const handleRemoveImage = async (fileId: string) => {
    if (pendingFileIds.includes(fileId)) {
      await momentService.deleteImage(fileId);
      setPendingFileIds((prev) => prev.filter((id) => id !== fileId));
    }
    // 已保存的图片不在此时删除，保存修改时由 MomentService 对比关联后回收
  };

  const handleUploadChange = (next: string[]) => {
    const added = next.filter((id) => !fileIds.includes(id));
    if (added.length) setPendingFileIds((prev) => [...prev, ...added]);
    setFileIds(next);
  };

  const toggleProject = (id: string) => {
    setProjectIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  };

  const handleSubmit = async () => {
    if (!title.trim() && !content.trim() && fileIds.length === 0) {
      toast.error("至少写点什么，或者添加一张图片");
      return;
    }
    const date = new Date(createdAtLocal);
    if (Number.isNaN(date.getTime())) {
      toast.error("请选择有效的记录时间");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim() || undefined,
        content: content.trim() || undefined,
        mood: mood || undefined,
        location: location.trim() || undefined,
        createdAt: date.toISOString(),
        tagNames,
        projectIds,
        fileIds,
      };
      let saved: Moment;
      if (entry) {
        saved = await momentService.updateMoment(entry.moment.id, payload);
        toast.success("生活瞬间已更新");
      } else {
        saved = await momentService.createMoment(payload);
        toast.success("这一刻已经收进时间轴");
      }
      setPendingFileIds([]);
      await useMomentStore.getState().refresh();
      onSaved?.(saved);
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
      onClose={handleClose}
      title={entry ? "编辑生活瞬间" : "记录生活瞬间"}
      subtitle={
        entry
          ? "修改内容或图片不会影响已经获得的收藏品；移除的图片若不再被引用会一并清理。"
          : "不需要预设任务或完成条件，真实发生的任何一刻都值得记下来。"
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={handleClose} disabled={saving}>
            取消
          </Button>
          <Button variant="primary" size="sm" onClick={() => void handleSubmit()} disabled={saving}>
            {saving && <LoaderCircle size={15} className="animate-spin" aria-hidden />}
            {entry ? "保存修改" : "保存这一刻"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 pt-1">
        <div className="form-grid">
          <div>
            <label className="field-label" htmlFor="moment-time">
              发生时间
            </label>
            <input
              id="moment-time"
              type="datetime-local"
              className="input"
              value={createdAtLocal}
              onChange={(event) => setCreatedAtLocal(event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="moment-location">
              <MapPin size={13} className="mr-1 inline" aria-hidden />
              地点（可选）
            </label>
            <input
              id="moment-location"
              className="input"
              value={location}
              maxLength={80}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="例如：街角书店"
            />
          </div>
        </div>

        <div>
          <span className="field-label">
            <Smile size={13} className="mr-1 inline" aria-hidden />
            此刻心情（可选）
          </span>
          <div className="flex flex-wrap gap-1.5">
            {MOOD_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setMood(mood === option.value ? "" : option.value)}
                aria-pressed={mood === option.value}
                className={`chip chip-btn ${mood === option.value ? "selected" : ""}`}
              >
                <span aria-hidden>{option.emoji}</span>
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="moment-title">
            标题（可选）
          </label>
          <input
            id="moment-title"
            className="input"
            value={title}
            maxLength={80}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="给这一刻起个名字"
          />
        </div>

        <div>
          <label className="field-label" htmlFor="moment-content">
            想记下的话
          </label>
          <textarea
            id="moment-content"
            className="input !min-h-[110px]"
            value={content}
            maxLength={5000}
            onChange={(event) => setContent(event.target.value)}
            placeholder="发生了什么？当时在想什么？"
            rows={4}
          />
        </div>

        <div>
          <span className="field-label">图片</span>
          <ImageUploader
            value={fileIds}
            onChange={handleUploadChange}
            onRemove={handleRemoveImage}
            disabled={saving}
          />
        </div>

        <div>
          <span className="field-label">标签</span>
          <TagSelector value={tagNames} onChange={setTagNames} suggestions={tagSuggestions} />
        </div>

        <div>
          <span className="field-label">关联长期项目（可选）</span>
          {projects.length === 0 ? (
            <p className="text-[12.5px] text-ink-soft">还没有长期项目，可以在「项目」页创建一个。</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {projects.map((project) => {
                const active = projectIds.includes(project.id);
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => toggleProject(project.id)}
                    aria-pressed={active}
                    className={`chip chip-btn ${active ? "selected" : ""}`}
                  >
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ background: project.themeColor }}
                      aria-hidden
                    />
                    {project.title}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
