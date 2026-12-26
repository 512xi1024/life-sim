import { toDateKey } from "../domain/date";
import { AppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import {
  createMomentSchema,
  momentFilterSchema,
  parseWithSchema,
  updateMomentSchema,
} from "../domain/schemas";
import { processAndStoreImage } from "../infra/imageStorage";
import { getDb } from "../infra/db";
import { momentRepo } from "../infra/repositories/momentRepo";
import { userRepo } from "../infra/repositories/userRepo";
import type {
  Moment,
  MomentImage,
  MomentProject,
  Tag,
} from "../types";
import { unlockService } from "./unlockService";

export interface MomentEntry {
  moment: Moment;
  images: MomentImage[];
  tags: Tag[];
  projectIds: string[];
}

export interface MomentFilter {
  keyword?: string;
  tagId?: string;
  projectId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateMomentInput {
  title?: string;
  content?: string;
  mood?: string;
  location?: string;
  createdAt?: string;
  tagNames?: string[];
  projectIds?: string[];
  fileIds?: string[];
}

export type UpdateMomentInput = Partial<CreateMomentInput>;

function normalizeCreatedAt(value: string | undefined, fallback: string): string {
  if (value === undefined) return fallback;
  if (!value) throw new AppError("VALIDATION_ERROR", "记录时间不能为空");
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError("VALIDATION_ERROR", "记录时间格式无效");
  }
  return date.toISOString();
}

function normalizeTagNames(names: string[] | undefined): string[] {
  if (!names) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of names) {
    const name = raw.trim().replace(/^#/, "");
    if (!name || seen.has(name)) continue;
    seen.add(name);
    result.push(name);
  }
  return result;
}

async function buildEntries(moments: Moment[]): Promise<MomentEntry[]> {
  const [images, tags, momentTags, momentProjects] = await Promise.all([
    momentRepo.listImages(),
    momentRepo.listTags(),
    momentRepo.listMomentTags(),
    momentRepo.listMomentProjects(),
  ]);
  const tagMap = new Map(tags.map((t) => [t.id, t]));
  return moments.map((moment) => ({
    moment,
    images: images
      .filter((img) => img.momentId === moment.id)
      .sort((a, b) => a.sortOrder - b.sortOrder),
    tags: momentTags
      .filter((mt) => mt.momentId === moment.id)
      .map((mt) => tagMap.get(mt.tagId))
      .filter((t): t is Tag => Boolean(t)),
    projectIds: momentProjects
      .filter((mp) => mp.momentId === moment.id)
      .map((mp) => mp.projectId),
  }));
}

function matchesFilter(entry: MomentEntry, filter: MomentFilter): boolean {
  const { moment } = entry;
  if (filter.tagId && !entry.tags.some((t) => t.id === filter.tagId)) return false;
  if (filter.projectId && !entry.projectIds.includes(filter.projectId)) return false;
  if (filter.dateFrom || filter.dateTo) {
    const day = toDateKey(new Date(moment.createdAt));
    if (filter.dateFrom && day < filter.dateFrom) return false;
    if (filter.dateTo && day > filter.dateTo) return false;
  }
  if (filter.keyword) {
    const kw = filter.keyword.trim().toLowerCase();
    if (kw) {
      const text = [
        moment.title ?? "",
        moment.content ?? "",
        moment.location ?? "",
        ...entry.tags.map((t) => t.name),
      ]
        .join(" ")
        .toLowerCase();
      if (!text.includes(kw)) return false;
    }
  }
  return true;
}

/** 若文件不再被任何生活瞬间或头像引用，则删除 Blob */
async function gcFileIfUnreferenced(fileId: string): Promise<void> {
  const database = getDb();
  const imageRefs = await database.momentImages.where("fileId").equals(fileId).count();
  if (imageRefs > 0) return;
  const profile = await userRepo.getProfile();
  if (profile?.avatarFileId === fileId) return;
  const exists = await userRepo.getFile(fileId);
  if (exists) await userRepo.deleteFile(fileId);
}

async function upsertTagsInsideTransaction(names: string[]): Promise<Tag[]> {
  const resolved: Tag[] = [];
  for (const name of names) {
    const existing = await momentRepo.findTagByName(name);
    if (existing) {
      resolved.push(existing);
    } else {
      const tag: Tag = { id: createId("tag"), name, createdAt: nowIso() };
      await momentRepo.addTag(tag);
      resolved.push(tag);
    }
  }
  return resolved;
}

export const momentService = {
  async getMoments(filter?: MomentFilter): Promise<Moment[]> {
    const entries = await momentService.getMomentEntries(filter);
    return entries.map((e) => e.moment);
  },

  async getMomentEntries(filter?: MomentFilter): Promise<MomentEntry[]> {
    const parsed = parseWithSchema(momentFilterSchema, filter ?? {});
    try {
      const moments = await momentRepo.listMoments();
      const entries = await buildEntries(moments);
      return entries
        .filter((entry) => matchesFilter(entry, parsed))
        .sort((a, b) => b.moment.createdAt.localeCompare(a.moment.createdAt));
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("STORAGE_ERROR", "读取生活瞬间失败", error);
    }
  },

  async getMomentDetail(id: string): Promise<MomentEntry | null> {
    const moment = await momentRepo.getMoment(id);
    if (!moment) return null;
    const [entry] = await buildEntries([moment]);
    return entry ?? null;
  },

  async createMoment(data: CreateMomentInput): Promise<Moment> {
    const input = parseWithSchema(createMomentSchema, data);
    const database = getDb();
    const now = nowIso();
    const tagNames = normalizeTagNames(input.tagNames);
    const fileIds = input.fileIds ?? [];
    const projectIds = Array.from(new Set(input.projectIds ?? []));

    const moment: Moment = {
      id: createId("moment"),
      title: input.title,
      content: input.content,
      mood: input.mood,
      location: input.location,
      createdAt: normalizeCreatedAt(input.createdAt, now),
      updatedAt: now,
    };

    try {
      await database.transaction(
        "rw",
        [database.moments, database.momentImages, database.files, database.tags, database.momentTags, database.momentProjects, database.projects],
        async () => {
          for (const fileId of fileIds) {
            const file = await userRepo.getFile(fileId);
            if (!file) throw new AppError("NOT_FOUND", "所选图片已失效，请重新上传");
          }
          await momentRepo.addMoment(moment);
          const tags = await upsertTagsInsideTransaction(tagNames);
          for (const tag of tags) {
            await momentRepo.addMomentTag({ momentId: moment.id, tagId: tag.id });
          }
          for (let i = 0; i < fileIds.length; i++) {
            await momentRepo.addImage({
              id: createId("mimg"),
              momentId: moment.id,
              fileId: fileIds[i],
              sortOrder: i,
            });
          }
          for (const projectId of projectIds) {
            const project = await database.projects.get(projectId);
            if (!project) throw new AppError("NOT_FOUND", "关联的项目不存在或已被删除");
            await momentRepo.addMomentProject({ momentId: moment.id, projectId });
          }
        },
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("STORAGE_ERROR", "保存生活瞬间失败", error);
    }

    await unlockService.handleEvent({ type: "moment.created", moment });
    return moment;
  },

  async updateMoment(id: string, data: UpdateMomentInput): Promise<Moment> {
    const patch = parseWithSchema(updateMomentSchema, data);
    const database = getDb();
    const existing = await momentRepo.getMoment(id);
    if (!existing) throw new AppError("NOT_FOUND", "生活瞬间不存在或已被删除");

    const updated: Moment = {
      ...existing,
      title: patch.title !== undefined ? patch.title || undefined : existing.title,
      content: patch.content !== undefined ? patch.content || undefined : existing.content,
      mood: patch.mood !== undefined ? patch.mood || undefined : existing.mood,
      location: patch.location !== undefined ? patch.location || undefined : existing.location,
      createdAt:
        patch.createdAt !== undefined
          ? normalizeCreatedAt(patch.createdAt, existing.createdAt)
          : existing.createdAt,
      updatedAt: nowIso(),
    };
    const hasFileChange = patch.fileIds !== undefined;
    const removedFileIds: string[] = [];

    // 编辑后仍需满足「至少保留文字或一张图片」，避免保存出空白瞬间
    const willHaveImages = hasFileChange
      ? (patch.fileIds?.length ?? 0) > 0
      : (await momentRepo.listImages(id)).length > 0;
    if (!updated.title && !updated.content && !willHaveImages) {
      throw new AppError("VALIDATION_ERROR", "生活瞬间至少需要保留文字或一张图片");
    }

    try {
      await database.transaction(
        "rw",
        [database.moments, database.momentImages, database.files, database.tags, database.momentTags, database.momentProjects, database.projects],
        async () => {
          await momentRepo.putMoment(updated);

          if (patch.tagNames !== undefined) {
            const tags = await upsertTagsInsideTransaction(normalizeTagNames(patch.tagNames));
            await momentRepo.deleteMomentTagsByMoment(id);
            for (const tag of tags) {
              await momentRepo.addMomentTag({ momentId: id, tagId: tag.id });
            }
          }

          if (patch.projectIds !== undefined) {
            const projectIds = Array.from(new Set(patch.projectIds));
            for (const projectId of projectIds) {
              const project = await database.projects.get(projectId);
              if (!project) throw new AppError("NOT_FOUND", "关联的项目不存在或已被删除");
            }
            await momentRepo.deleteMomentProjectsByMoment(id);
            const links: MomentProject[] = projectIds.map((projectId) => ({ momentId: id, projectId }));
            for (const link of links) await momentRepo.addMomentProject(link);
          }

          if (hasFileChange) {
            const nextFileIds = patch.fileIds ?? [];
            const existingImages = await momentRepo.listImages(id);
            const existingByFile = new Map(existingImages.map((img) => [img.fileId, img]));
            for (const fileId of nextFileIds) {
              const file = await userRepo.getFile(fileId);
              if (!file) throw new AppError("NOT_FOUND", "所选图片已失效，请重新上传");
            }
            for (const img of existingImages) {
              if (!nextFileIds.includes(img.fileId)) {
                await database.momentImages.delete(img.id);
                removedFileIds.push(img.fileId);
              }
            }
            for (let i = 0; i < nextFileIds.length; i++) {
              const fileId = nextFileIds[i];
              const existingImage = existingByFile.get(fileId);
              if (existingImage) {
                await database.momentImages.put({ ...existingImage, sortOrder: i });
              } else {
                await momentRepo.addImage({
                  id: createId("mimg"),
                  momentId: id,
                  fileId,
                  sortOrder: i,
                });
              }
            }
          }
        },
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("STORAGE_ERROR", "更新生活瞬间失败", error);
    }

    for (const fileId of removedFileIds) {
      await gcFileIfUnreferenced(fileId);
    }
    return updated;
  },

  /** 删除记录：图片在不再被引用时一并清理；不会删除已获得的收藏品 */
  async deleteMoment(id: string): Promise<void> {
    const database = getDb();
    const existing = await momentRepo.getMoment(id);
    if (!existing) throw new AppError("NOT_FOUND", "生活瞬间不存在或已被删除");
    let fileIds: string[] = [];
    try {
      fileIds = await database.transaction(
        "rw",
        [database.moments, database.momentImages, database.momentTags, database.momentProjects],
        async () => {
          const images = await momentRepo.listImages(id);
          await momentRepo.deleteMomentTagsByMoment(id);
          await momentRepo.deleteMomentProjectsByMoment(id);
          await momentRepo.deleteImagesByMoment(id);
          await momentRepo.deleteMoment(id);
          return images.map((img) => img.fileId);
        },
      );
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "删除生活瞬间失败", error);
    }
    for (const fileId of fileIds) {
      await gcFileIfUnreferenced(fileId);
    }
  },

  /** 校验并保存单张图片到 files 表，返回 fileId */
  async uploadImage(file: File): Promise<string> {
    const stored = await processAndStoreImage(file);
    return stored.id;
  },

  /** 删除尚未被引用的图片；正在被记录或头像使用时拒绝 */
  async deleteImage(fileId: string): Promise<void> {
    const file = await userRepo.getFile(fileId);
    if (!file) throw new AppError("NOT_FOUND", "图片文件不存在");
    const imageRefs = await getDb().momentImages.where("fileId").equals(fileId).count();
    const profile = await userRepo.getProfile();
    if (imageRefs > 0 || profile?.avatarFileId === fileId) {
      throw new AppError("CONFLICT", "图片正在被生活瞬间或头像使用，不能直接删除");
    }
    await userRepo.deleteFile(fileId);
  },

  async getTags(): Promise<Tag[]> {
    const tags = await momentRepo.listTags();
    return tags.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
  },
};
