import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { useRef, useState } from "react";
import { errorMessage } from "../../domain/errors";
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGES_PER_MOMENT } from "../../infra/imageStorage";
import { momentService } from "../../services/momentService";
import { toast } from "../../stores/useUIStore";
import { FileImage } from "./FileImage";
import { ImageViewer } from "./ImageViewer";

interface ImageUploaderProps {
  value: string[];
  onChange: (fileIds: string[]) => void;
  /** 移除某张图片时回调（由表单决定是否立即删除未保存的文件） */
  onRemove?: (fileId: string) => void | Promise<void>;
  max?: number;
  disabled?: boolean;
}

/**
 * 图片上传：选择 → 校验类型/大小 → 统一转为 WebP 并压缩 → 存入 IndexedDB files 表 → 返回 fileId。
 * 业务记录只持有 fileId，不直接保存文件内容。
 */
export function ImageUploader({
  value,
  onChange,
  onRemove,
  max = MAX_IMAGES_PER_MOMENT,
  disabled = false,
}: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    const remaining = max - value.length;
    if (remaining <= 0) {
      toast.error(`最多添加 ${max} 张图片`);
      return;
    }
    if (files.length > remaining) {
      toast.info(`最多还能添加 ${remaining} 张，已选取前 ${remaining} 张`);
    }
    setBusy(true);
    const added: string[] = [];
    try {
      for (const file of files.slice(0, remaining)) {
        try {
          const fileId = await momentService.uploadImage(file);
          added.push(fileId);
        } catch (error) {
          toast.error(`${file.name}：${errorMessage(error)}`);
        }
      }
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
      if (added.length) onChange([...value, ...added]);
    }
  };

  const handleRemove = async (fileId: string) => {
    try {
      if (onRemove) await onRemove(fileId);
      onChange(value.filter((id) => id !== fileId));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
        {value.map((fileId, i) => (
          <div
            key={fileId}
            className="relative aspect-square overflow-hidden rounded-2xl border border-ink/10 bg-paper-deep/50"
          >
            <FileImage
              fileId={fileId}
              alt={`已添加的图片 ${i + 1}`}
              className="h-full w-full"
              onClick={() => setViewerIndex(i)}
            />
            {!disabled && (
              <button
                type="button"
                onClick={() => void handleRemove(fileId)}
                className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-[rgba(60,47,38,0.72)] text-white hover:bg-[rgba(60,47,38,0.9)]"
                aria-label={`移除第 ${i + 1} 张图片`}
              >
                <X size={15} />
              </button>
            )}
          </div>
        ))}
        {value.length < max && !disabled && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-ink/20 bg-paper/50 text-ink-soft transition-colors hover:border-sage hover:bg-cream disabled:opacity-60"
            aria-label="添加图片"
          >
            {busy ? (
              <LoaderCircle size={22} className="animate-spin" aria-hidden />
            ) : (
              <ImagePlus size={22} aria-hidden />
            )}
            <span className="text-[11.5px]">{busy ? "处理中" : "添加图片"}</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES.join(",")}
        multiple
        className="hidden"
        onChange={(event) => void handleFiles(event.target.files)}
        aria-label="选择图片文件"
      />
      <p className="field-hint">
        支持 JPG / PNG / WebP，单张不超过 10MB，上传后统一转为 WebP 保存，最多 {max} 张（当前 {value.length}/{max}）
      </p>
      <ImageViewer fileIds={value} index={viewerIndex} onClose={() => setViewerIndex(null)} onIndexChange={setViewerIndex} />
    </div>
  );
}
