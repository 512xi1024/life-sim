import { MapPin, Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "../components/common/Button";
import { FileImage } from "../components/common/FileImage";
import { ImageViewer } from "../components/common/ImageViewer";
import { GamePage } from "../components/layout/GamePage";
import { EmptyState, ErrorState, LoadingState } from "../components/common/States";
import { MomentFormModal } from "../components/moments/MomentFormModal";
import { formatMomentTime, moodOption } from "../components/moments/MomentCard";
import { errorMessage } from "../domain/errors";
import { momentService, type MomentEntry } from "../services/momentService";
import { useMomentStore } from "../stores/useMomentStore";
import { useProjectStore } from "../stores/useProjectStore";
import { confirmAction, toast } from "../stores/useUIStore";

export function MomentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [entry, setEntry] = useState<MomentEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const projects = useProjectStore((s) => s.projects);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const result = await momentService.getMomentDetail(id);
      setEntry(result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
  }, [load]);

  const handleDelete = async () => {
    if (!entry) return;
    const ok = await confirmAction({
      title: "删除这条生活瞬间？",
      message:
        "删除后不再被引用的图片会一并清理。已经获得的收藏品会继续保留在图鉴里，但它的来源记录会显示为已删除。",
      confirmLabel: "删除",
      danger: true,
    });
    if (!ok) return;
    try {
      await useMomentStore.getState().deleteMoment(entry.moment.id);
      toast.success("生活瞬间已删除");
      navigate("/moments", { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const mood = moodOption(entry?.moment.mood);
  const fileIds = entry?.images.map((img) => img.fileId) ?? [];
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  return (
    <GamePage
      tone="#f6d6ab"
      icon="/ui/home/moments.webp"
      title={entry?.moment.title || "瞬间详情"}
      subtitle={entry ? formatMomentTime(entry.moment.createdAt) : undefined}
      actions={
        entry ? (
          <>
            <button
              type="button"
              className="qp-btn ghost small"
              onClick={() => setEditOpen(true)}
              aria-label="编辑这条瞬间"
            >
              <Pencil size={15} aria-hidden />
              编辑
            </button>
            <button
              type="button"
              className="qp-btn danger small"
              onClick={() => void handleDelete()}
              aria-label="删除这条瞬间"
            >
              <Trash2 size={15} aria-hidden />
              删除
            </button>
          </>
        ) : undefined
      }
      onClose={() => navigate("/moments")}
    >
      <div className="qp-scroll gp-scroll">
        <div className="gp-inner" style={{ width: "100%", maxWidth: 880, margin: "0 auto" }}>
          {loading && <LoadingState label="翻开这一页…" />}
          {!loading && error && <ErrorState message={error} onRetry={() => void load()} />}
          {!loading && !error && !entry && (
            <div className="card">
              <EmptyState
                title="这条生活瞬间不存在"
                description="它可能已经被删除了。"
                action={
                  <Button variant="primary" size="sm" onClick={() => navigate("/moments")}>
                    回到时间轴
                  </Button>
                }
              />
            </div>
          )}
          {!loading && !error && entry && (
            <article className="card overflow-hidden">
              {fileIds.length > 0 && (
                <div className={`grid gap-[3px] ${fileIds.length === 1 ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3"}`}>
                  {fileIds.map((fileId, index) => (
                    <button
                      key={fileId}
                      type="button"
                      className={`overflow-hidden bg-paper-deep/50 ${fileIds.length === 1 ? "max-h-[420px]" : "aspect-square"}`}
                      onClick={() => setViewerIndex(index)}
                      aria-label={`查看第 ${index + 1} 张图片`}
                    >
                      <FileImage
                        fileId={fileId}
                        alt={`${entry.moment.title ?? "生活瞬间"} 图片 ${index + 1}`}
                        className={`h-full w-full ${fileIds.length === 1 ? "object-contain" : ""}`}
                      />
                    </button>
                  ))}
                </div>
              )}

              <div className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {mood && (
                    <span className="chip chip-sage">
                      <span aria-hidden>{mood.emoji}</span>
                      {mood.label}
                    </span>
                  )}
                  {entry.moment.location && (
                    <span className="chip chip-outline">
                      <MapPin size={12} aria-hidden />
                      {entry.moment.location}
                    </span>
                  )}
                  {entry.tags.map((tag) => (
                    <span key={tag.id} className="chip chip-sage">
                      #{tag.name}
                    </span>
                  ))}
                  {entry.projectIds.map((projectId) => {
                    const project = projectMap.get(projectId);
                    if (!project) return null;
                    return (
                      <Link key={projectId} to={`/projects/${project.id}`} className="chip chip-terracotta hover:brightness-95">
                        项目 · {project.title}
                        {project.status !== "active" && (
                          <span className="opacity-70">（{project.status === "paused" ? "已暂停" : "已归档"}）</span>
                        )}
                      </Link>
                    );
                  })}
                </div>

                {entry.moment.title && (
                  <h2 className="mt-3 font-serif text-[24px] leading-snug text-ink">{entry.moment.title}</h2>
                )}
                {entry.moment.content ? (
                  <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-[1.85] text-ink">
                    {entry.moment.content}
                  </p>
                ) : (
                  <p className="mt-3 text-[13.5px] text-ink-soft">这条记录没有文字，只有画面。</p>
                )}

                <div className="soft-divider my-4" />
                <p className="text-[12px] text-ink-faint">
                  发生时间：{formatMomentTime(entry.moment.createdAt)}
                  {entry.images.length > 0 && ` · ${entry.images.length} 张图片`}
                </p>
              </div>
            </article>
          )}
        </div>
      </div>

      <ImageViewer
        fileIds={fileIds}
        index={viewerIndex}
        onClose={() => setViewerIndex(null)}
        onIndexChange={setViewerIndex}
      />
      <MomentFormModal
        open={editOpen}
        entry={entry}
        onClose={() => setEditOpen(false)}
        onSaved={() => void load()}
      />
    </GamePage>
  );
}
