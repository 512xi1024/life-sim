import { AppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import { userRepo } from "./repositories/userRepo";
import type { StoredFile } from "../types";

export const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
export const MAX_IMAGES_PER_MOMENT = 9;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const COMPRESS_THRESHOLD = 1.5 * 1024 * 1024;
const MAX_DIMENSION = 1600;

function validateImage(file: File): void {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    throw new AppError(
      "UNSUPPORTED_FILE_TYPE",
      `不支持的图片格式：${file.type || "未知"}，仅支持 JPG / PNG / WebP`,
    );
  }
  if (file.size > MAX_IMAGE_SIZE) {
    const mb = (file.size / 1024 / 1024).toFixed(1);
    throw new AppError("FILE_TOO_LARGE", `图片过大（${mb}MB），单张不能超过 10MB`);
  }
  if (file.size === 0) {
    throw new AppError("UNSUPPORTED_FILE_TYPE", "图片文件为空，请重新选择");
  }
}

async function compressImage(file: File): Promise<File> {
  if (file.size <= COMPRESS_THRESHOLD) return file;
  if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") {
    return file;
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("图片解码失败"));
      img.src = objectUrl;
    });
    const scale = Math.min(1, MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(image, 0, 0, width, height);
    const type = file.type === "image/png" ? "image/png" : "image/webp";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, type, 0.85),
    );
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.${type === "image/png" ? "png" : "webp"}`, {
      type,
    });
  } catch {
    // 压缩只是优化，失败时使用原图，不阻塞上传
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** 校验 → 必要时压缩 → 存入 IndexedDB files 表（Blob 与业务数据分离） */
export async function processAndStoreImage(file: File): Promise<StoredFile> {
  validateImage(file);
  const processed = await compressImage(file);
  if (processed.size > MAX_IMAGE_SIZE) {
    throw new AppError("FILE_TOO_LARGE", "压缩后的图片仍超过 10MB，请更换图片");
  }
  const stored: StoredFile = {
    id: createId("file"),
    name: processed.name || file.name,
    type: processed.type,
    size: processed.size,
    blob: processed,
    createdAt: nowIso(),
  };
  try {
    await userRepo.addFile(stored);
  } catch (error) {
    throw new AppError("STORAGE_ERROR", "图片保存到本地数据库失败，请检查存储空间", error);
  }
  return stored;
}

export function objectUrlForBlob(blob: Blob): string {
  return URL.createObjectURL(blob);
}
