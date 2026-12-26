import { ImageOff, LoaderCircle } from "lucide-react";
import { cx } from "../../utils/cx";
import { useFileUrl } from "../../hooks/useFileUrl";

interface FileImageProps {
  fileId: string | null | undefined;
  alt: string;
  className?: string;
  onClick?: () => void;
}

/** 业务数据只保存 fileId，这里从 files 表按需读取 Blob 并展示 */
export function FileImage({ fileId, alt, className, onClick }: FileImageProps) {
  const { url, loading, error } = useFileUrl(fileId);

  if (!fileId) {
    return (
      <div className={cx("flex items-center justify-center bg-paper-deep/60 text-ink-faint", className)}>
        <ImageOff size={20} aria-hidden />
      </div>
    );
  }
  if (loading) {
    return (
      <div className={cx("flex items-center justify-center bg-paper-deep/60 text-ink-faint", className)}>
        <LoaderCircle size={20} className="animate-spin" aria-hidden />
      </div>
    );
  }
  if (error || !url) {
    return (
      <div className={cx("flex flex-col items-center justify-center gap-1 bg-paper-deep/60 text-ink-faint", className)}>
        <ImageOff size={20} aria-hidden />
        <span className="text-[11px]">图片已失效</span>
      </div>
    );
  }
  return (
    <img
      src={url}
      alt={alt}
      className={cx("object-cover", onClick && "cursor-zoom-in", className)}
      onClick={onClick}
      draggable={false}
    />
  );
}
