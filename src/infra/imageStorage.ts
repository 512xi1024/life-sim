import { AppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import { userRepo } from "./repositories/userRepo";
import type { StoredFile } from "../types";

export const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
export const MAX_IMAGES_PER_MOMENT = 9;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** 上传图片统一转为 WebP 保存：最长边超过该值时等比缩小 */
export const WEBP_MAX_DIMENSION = 1600;
/** WebP 编码质量（0–1） */
export const WEBP_QUALITY = 0.85;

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

/**
 * 用户上传图片统一转为 WebP（JPG / PNG / WebP 都重新编码）：
 * - 最长边超过 WEBP_MAX_DIMENSION 时等比缩小；
 * - 透明底的 PNG 保留 alpha 写入 WebP；
 * - 没有 Canvas 或不支持 WebP 编码（旧浏览器、测试环境）时回退原文件，不阻塞上传。
 */
async function convertToWebp(file: File): Promise<File> {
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
    const naturalWidth = image.naturalWidth || image.width;
    const naturalHeight = image.naturalHeight || image.height;
    if (!naturalWidth || !naturalHeight) return file;
    const scale = Math.min(
      1,
      WEBP_MAX_DIMENSION / Math.max(naturalWidth, naturalHeight),
    );
    const width = Math.max(1, Math.round(naturalWidth * scale));
    const height = Math.max(1, Math.round(naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", WEBP_QUALITY),
    );
    // 浏览器不支持 WebP 编码时 toBlob 会回落成 PNG，这里回退原文件避免假 WebP
    if (!blob || blob.type !== "image/webp") return file;
    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${baseName}.webp`, { type: "image/webp" });
  } catch {
    // 转换只是优化：解码失败等情况下继续使用原图，不阻塞上传
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** 校验 → 统一转为 WebP → 存入 IndexedDB files 表（Blob 与业务数据分离） */
export async function processAndStoreImage(file: File): Promise<StoredFile> {
  validateImage(file);
  const processed = await convertToWebp(file);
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
