import { Clock, MapPin, Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import type { MomentEntry } from "../../services/momentService";
import { MOOD_OPTIONS } from "../../types";
import { FileImage } from "../common/FileImage";

export function moodOption(value?: string) {
  if (!value) return undefined;
  return MOOD_OPTIONS.find((m) => m.value === value);
}

export function formatMomentTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const week = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 周${week} ${hh}:${mm}`;
}

interface MomentCardProps {
  entry: MomentEntry;
  projectNames?: Map<string, string>;
  onEdit?: () => void;
  onDelete?: () => void;
  /** 首页「最近瞬间」使用的紧凑样式 */
  compact?: boolean;
}

export function MomentCard({ entry, projectNames, onEdit, onDelete, compact = false }: MomentCardProps) {
  const { moment, images, tags, projectIds } = entry;
  const mood = moodOption(moment.mood);
  const to = `/moments/${moment.id}`;
  const title = moment.title || (moment.content ? moment.content.split("\n")[0].slice(0, 28) : "未命名瞬间");
  const shown = images.slice(0, compact ? 3 : 6);
  const extra = images.length - shown.length;

  return (
    <article className="card overflow-hidden">
      {shown.length > 0 && (
        <Link to={to} className="relative grid grid-cols-3 gap-[3px]" aria-label={`查看瞬间：${title}`}>
          {shown.map((img, index) => (
            <div key={img.id} className="relative aspect-[4/3] overflow-hidden bg-paper-deep/60">
              <FileImage fileId={img.fileId} alt={`${title} 的图片 ${index + 1}`} className="h-full w-full" />
              {index === shown.length - 1 && extra > 0 && (
                <div className="absolute inset-0 flex items-center justify-center bg-[rgba(60,47,38,0.5)] text-[18px] font-bold text-white">
                  +{extra}
                </div>
              )}
            </div>
          ))}
        </Link>
      )}
      <div className={compact ? "p-3" : "p-3.5 sm:p-4"}>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-ink-soft">
              <span className="inline-flex items-center gap-1">
                <Clock size={12} aria-hidden />
                {formatMomentTime(moment.createdAt)}
              </span>
              {mood && (
                <span className="chip chip-sage !py-0.5">
                  <span aria-hidden>{mood.emoji}</span>
                  {mood.label}
                </span>
              )}
            </div>
            <Link to={to} className="mt-1 block">
              <h3 className={`break-words font-serif font-bold leading-snug text-ink hover:text-forest-deep ${compact ? "text-[15.5px]" : "text-[17px]"}`}>
                {title}
              </h3>
            </Link>
            {moment.content && (
              <p className={`mt-1 whitespace-pre-line break-words text-[13.5px] leading-relaxed text-ink-soft ${compact ? "line-clamp-2" : "line-clamp-3"}`}>
                {moment.content}
              </p>
            )}
            {(moment.location || tags.length > 0 || projectIds.length > 0) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {moment.location && (
                  <span className="chip chip-outline">
                    <MapPin size={12} aria-hidden />
                    {moment.location}
                  </span>
                )}
                {tags.map((tag) => (
                  <span key={tag.id} className="chip chip-sage">
                    #{tag.name}
                  </span>
                ))}
                {projectNames &&
                  projectIds.map((id) => {
                    const name = projectNames.get(id);
                    if (!name) return null;
                    return (
                      <span key={id} className="chip chip-terracotta">
                        {name}
                      </span>
                    );
                  })}
              </div>
            )}
          </div>

          {(onEdit || onDelete) && (
            <div className="flex shrink-0 items-center">
              {onEdit && (
                <button type="button" className="icon-btn" onClick={onEdit} aria-label={`编辑瞬间：${title}`}>
                  <Pencil size={17} aria-hidden />
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  className="icon-btn hover:!bg-danger-soft hover:!text-danger"
                  onClick={onDelete}
                  aria-label={`删除瞬间：${title}`}
                >
                  <Trash2 size={17} aria-hidden />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
