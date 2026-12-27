import { FilterX, Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { GamePage } from "../components/layout/GamePage";
import { MomentFormModal } from "../components/moments/MomentFormModal";
import { confirmAction, toast } from "../stores/useUIStore";
import { useMomentStore } from "../stores/useMomentStore";
import { useProjectStore } from "../stores/useProjectStore";
import { errorMessage } from "../domain/errors";
import { useFileUrl } from "../hooks/useFileUrl";
import { journalService, type JournalDay } from "../services/journalService";
import type { MomentEntry } from "../services/momentService";
import { sound } from "../services/soundService";
import { cx } from "../utils/cx";

const PAGE_SIZE = 8;
const TILTS = ["-2.4deg", "1.9deg", "-1.1deg", "2.6deg", "1.4deg", "-2deg", "2.2deg", "-1.6deg"];
const PINS = ["#eb7062", "#59b6a1", "#f3bb43", "#719bcd", "#58ad93", "#e87767", "#f3b040"];

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function momentTitle(entry: MomentEntry): string {
  return entry.moment.title || entry.moment.content?.trim().slice(0, 24) || "一段心情";
}

function MomentPolaroid({
  entry,
  index,
  onOpen,
  onEdit,
  onDelete,
}: {
  entry: MomentEntry;
  index: number;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const firstImage = entry.images[0]?.fileId;
  const { url } = useFileUrl(firstImage);
  const hasImage = Boolean(firstImage && url);
  return (
    <article
      className={cx("mo-card", !hasImage && "is-note")}
      style={
        {
          "--mo-tilt": TILTS[index % TILTS.length],
          "--mo-pin": PINS[index % PINS.length],
          "--mo-tape": ["#8cccae", "#e9ab90", "#f3c05f"][index % 3],
        } as React.CSSProperties
      }
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onOpen();
      }}
    >
      <span className="mo-pin" aria-hidden />
      {index % 3 === 1 && <span className="mo-tape" aria-hidden />}
      <div className="mo-photo">
        {hasImage ? (
          <img src={url ?? undefined} alt="" draggable={false} />
        ) : (
          <span className="mo-photo-empty" aria-hidden>
            📷
          </span>
        )}
      </div>
      <h3 className="mo-title">{momentTitle(entry)}</h3>
      <span className="mo-date">{formatShortDate(entry.moment.createdAt)}</span>
      <div className="mo-actions">
        <button
          type="button"
          className="mo-action"
          aria-label={`编辑「${momentTitle(entry)}」`}
          onClick={(event) => {
            event.stopPropagation();
            onEdit();
          }}
        >
          <Pencil size={14} aria-hidden />
        </button>
        <button
          type="button"
          className="mo-action"
          aria-label={`删除「${momentTitle(entry)}」`}
          onClick={(event) => {
            event.stopPropagation();
            onDelete();
          }}
        >
          <Trash2 size={14} aria-hidden />
        </button>
      </div>
    </article>
  );
}

/** 生活瞬间（Figma「生活瞬间」）：自由摆放的拍立得软木板 + 角色日志。 */
export function MomentsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"all" | "photos" | "journal">("all");
  const [keyword, setKeyword] = useState("");
  const debouncedKeyword = useDebounced(keyword, 300);
  const [tagId, setTagId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<MomentEntry | null>(null);
  const [journal, setJournal] = useState<JournalDay[]>([]);
  const [journalLoading, setJournalLoading] = useState(false);

  const entries = useMomentStore((s) => s.entries);
  const tags = useMomentStore((s) => s.tags);
  const loading = useMomentStore((s) => s.loading);
  const loaded = useMomentStore((s) => s.loaded);
  const error = useMomentStore((s) => s.error);
  const projects = useProjectStore((s) => s.projects);

  const filter = useMemo(
    () => ({
      keyword: debouncedKeyword.trim() || undefined,
      tagId: tagId || undefined,
      projectId: projectId || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    }),
    [debouncedKeyword, tagId, projectId, dateFrom, dateTo],
  );

  const hasActiveFilter = Boolean(keyword.trim() || tagId || projectId || dateFrom || dateTo);

  useEffect(() => {
    if (useProjectStore.getState().projects.length === 0) {
      void useProjectStore.getState().loadProjects();
    }
  }, []);

  useEffect(() => {
    setVisible(PAGE_SIZE);
    void useMomentStore.getState().load(filter);
  }, [filter]);

  const loadJournal = () => {
    setJournalLoading(true);
    void journalService
      .getJournal(7)
      .then((days) => setJournal(days))
      .catch(() => undefined)
      .finally(() => setJournalLoading(false));
  };

  useEffect(() => {
    if (tab === "journal" || journal.length === 0) loadJournal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const filteredByPhotos = useMemo(
    () => (tab === "photos" ? entries.filter((entry) => entry.images.length > 0) : entries),
    [entries, tab],
  );
  const shown = filteredByPhotos.slice(0, visible);
  const todayJournal = journal[0];

  const clearFilters = () => {
    setKeyword("");
    setTagId("");
    setProjectId("");
    setDateFrom("");
    setDateTo("");
  };

  const openCreate = () => {
    setEditingEntry(null);
    setFormOpen(true);
  };

  const handleDelete = async (entry: MomentEntry) => {
    const title = entry.moment.title || "这条生活瞬间";
    const ok = await confirmAction({
      title: "删除这条生活瞬间？",
      message: `「${title}」会被永久删除哦，没再被用到的图片也会一起收走。\n已经拿到的收藏品会好好留在图鉴里～`,
      confirmLabel: "删除",
      danger: true,
    });
    if (!ok) return;
    try {
      await useMomentStore.getState().deleteMoment(entry.moment.id);
      toast.success("生活瞬间已删除");
      if (tab === "journal") loadJournal();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const journalExcerpt =
    todayJournal?.entries
      .slice(0, 3)
      .map((entry) => entry.text)
      .join(" ") ?? "今天的故事还在慢慢发生……";

  return (
    <>
      <GamePage
        tone="#f6d6ab"
        icon="/ui/home/moments.webp"
        title="生活瞬间"
        subtitle={`时间轴 · 共 ${entries.length} 条${hasActiveFilter ? "（已筛选）" : ""}`}
        actions={
          <>
            <button
              type="button"
              className={cx("qp-tab", tab === "all" && "is-active")}
              onClick={() => {
                setTab("all");
                sound.play("click");
              }}
            >
              全部
            </button>
            <button
              type="button"
              className={cx("qp-tab", tab === "photos" && "is-active")}
              onClick={() => {
                setTab("photos");
                sound.play("click");
              }}
            >
              有照片
            </button>
            <button
              type="button"
              className={cx("qp-tab", tab === "journal" && "is-active")}
              onClick={() => {
                setTab("journal");
                sound.play("click");
              }}
            >
              角色日志
            </button>
            <button
              type="button"
              className="qp-btn yellow"
              onClick={() => {
                openCreate();
                sound.play("open");
              }}
            >
              <Plus size={18} aria-hidden /> 上传
            </button>
          </>
        }
      >
        <div className="mo-layout">
          <div className="mo-filter-row" style={{ flex: "0 0 auto" }}>
            <button
              type="button"
              className={cx("qp-tab small", filterOpen && "is-active")}
              onClick={() => setFilterOpen((v) => !v)}
            >
              筛选 {hasActiveFilter ? "· 已启用" : ""}
            </button>
            {hasActiveFilter && (
              <button type="button" className="qp-tab small" onClick={clearFilters}>
                <FilterX size={14} aria-hidden /> 清除筛选
              </button>
            )}
            <span className="qp-subtitle" style={{ fontSize: 13 }}>
              拍立得会按时间收起你的小日子 ✦
            </span>
          </div>

          {filterOpen && (
            <div className="mo-filters">
              <div className="mo-filter-row">
                <input
                  className="qp-input"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder="搜索标题、文字、地点或标签…"
                  aria-label="搜索生活瞬间"
                />
                <select
                  className="qp-input"
                  style={{ width: 190 }}
                  value={projectId}
                  onChange={(event) => setProjectId(event.target.value)}
                  aria-label="按关联项目筛选"
                >
                  <option value="">全部项目</option>
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="mo-filter-row">
                <label className="qp-subtitle" style={{ fontSize: 13 }}>
                  从
                  <input
                    type="date"
                    className="qp-input"
                    style={{ width: 150, marginLeft: 6 }}
                    value={dateFrom}
                    onChange={(event) => setDateFrom(event.target.value)}
                    aria-label="开始日期"
                  />
                </label>
                <label className="qp-subtitle" style={{ fontSize: 13 }}>
                  到
                  <input
                    type="date"
                    className="qp-input"
                    style={{ width: 150, marginLeft: 6 }}
                    value={dateTo}
                    onChange={(event) => setDateTo(event.target.value)}
                    aria-label="结束日期"
                  />
                </label>
              </div>
              {tags.length > 0 && (
                <div className="mo-filter-row" role="group" aria-label="按标签筛选">
                  <button
                    type="button"
                    className={cx("qp-tab small", !tagId && "is-active")}
                    onClick={() => setTagId("")}
                  >
                    全部标签
                  </button>
                  {tags.map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      className={cx("qp-tab small", tagId === tag.id && "is-active")}
                      onClick={() => setTagId(tagId === tag.id ? "" : tag.id)}
                    >
                      #{tag.name}
                      {tagId === tag.id && <X size={12} aria-hidden />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "journal" ? (
            <div className="mo-journal-view">
              {journalLoading && journal.length === 0 && (
                <div className="qp-empty">正在翻开小伴的日志…</div>
              )}
              {journal.map((day) => (
                <section key={day.date} className="mo-journal-day">
                  <h4>{day.label}</h4>
                  <div className="mo-journal-entries">
                    {day.entries.map((entry) => (
                      <div key={entry.id} className="mo-journal-entry">
                        <span className="mo-journal-glyph" aria-hidden>
                          {entry.kind === "task"
                            ? "✓"
                            : entry.kind === "moment"
                              ? "◉"
                              : entry.kind === "collection"
                                ? "✦"
                                : entry.kind === "project"
                                  ? "⚑"
                                  : "·"}
                        </span>
                        <time>{entry.time}</time>
                        <span>{entry.text}</span>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <>
              {loading && !loaded && <div className="qp-empty">正在翻开你的时间轴…</div>}
              {!loading && error && !loaded && (
                <div className="qp-empty">{error}</div>
              )}
              {loaded && filteredByPhotos.length === 0 && (
                <div className="mo-board">
                  <div className="mo-empty">
                    <div>{hasActiveFilter ? "没有找到符合条件的瞬间哦" : tab === "photos" ? "还没有带照片的瞬间呢" : "还没有生活瞬间呀"}</div>
                    <button type="button" className="qp-btn yellow" onClick={openCreate}>
                      <Plus size={16} aria-hidden /> 记录第一条
                    </button>
                  </div>
                </div>
              )}
              {filteredByPhotos.length > 0 && (
                <div className="mo-board">
                  <div className="mo-grid">
                    {shown.map((entry, index) => (
                      <MomentPolaroid
                        key={entry.moment.id}
                        entry={entry}
                        index={index}
                        onOpen={() => {
                          sound.play("open");
                          navigate(`/moments/${entry.moment.id}`);
                        }}
                        onEdit={() => {
                          setEditingEntry(entry);
                          setFormOpen(true);
                        }}
                        onDelete={() => void handleDelete(entry)}
                      />
                    ))}
                    {tab === "all" && todayJournal && (
                      <article
                        className="mo-journal-card"
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          sound.play("open");
                          setTab("journal");
                          if (journal.length === 0) loadJournal();
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            sound.play("open");
                            setTab("journal");
                            if (journal.length === 0) loadJournal();
                          }
                        }}
                      >
                        <span className="mo-pin" style={{ background: "#e87970" }} aria-hidden />
                        <div className="mo-journal-head">
                          <img src="/ui/home/avatar.webp" alt="" draggable={false} />
                          <span>小伴的日志</span>
                        </div>
                        <div className="mo-journal-date">{todayJournal.label}</div>
                        <p className="mo-journal-excerpt">{journalExcerpt}</p>
                        <span className="mo-journal-link">翻开完整日志 ›</span>
                      </article>
                    )}
                  </div>
                </div>
              )}
              {visible < filteredByPhotos.length && (
                <button
                  type="button"
                  className="qp-btn ghost small co-more"
                  onClick={() => setVisible((v) => v + PAGE_SIZE)}
                >
                  还有 {filteredByPhotos.length - visible} 条，再翻一翻
                </button>
              )}
            </>
          )}
        </div>
      </GamePage>

      <MomentFormModal
        open={formOpen}
        entry={editingEntry}
        onClose={() => {
          setFormOpen(false);
          setEditingEntry(null);
        }}
      />
    </>
  );
}
