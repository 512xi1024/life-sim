import { AppError } from "../domain/errors";
import { nowIso } from "../domain/id";
import { parseWithSchema, profileSchema } from "../domain/schemas";
import { processAndStoreImage } from "../infra/imageStorage";
import { getDb } from "../infra/db";
import { collectionRepo } from "../infra/repositories/collectionRepo";
import { momentRepo } from "../infra/repositories/momentRepo";
import { projectRepo } from "../infra/repositories/projectRepo";
import { taskRepo } from "../infra/repositories/taskRepo";
import { userRepo } from "../infra/repositories/userRepo";
import type { UserProfile } from "../types";

export interface ProfileInput {
  nickname: string;
  bio: string;
  interests: string[];
}

export interface ProfileStats {
  tasksCompleted: number;
  moments: number;
  projectsTotal: number;
  projectsActive: number;
  projectsPaused: number;
  projectsArchived: number;
  nodesExplored: number;
  collectiblesOwned: number;
  templatesTotal: number;
}

export interface YearReview {
  year: number;
  moments: number;
  topTags: Array<{ name: string; count: number }>;
  moodCounts: Array<{ mood: string; count: number }>;
  tasksCompleted: number;
  collectiblesObtained: number;
  archivedProjects: number;
  months: number[]; // 12 个月的生活瞬间数量
}

async function deleteFileIfUnreferenced(fileId: string): Promise<void> {
  const refs = await getDb().momentImages.where("fileId").equals(fileId).count();
  if (refs > 0) return;
  await userRepo.deleteFile(fileId);
}

export const profileService = {
  async getProfile(): Promise<UserProfile> {
    const profile = await userRepo.getProfile();
    if (profile) return profile;
    return { nickname: "生活家", bio: "", interests: [], updatedAt: nowIso() };
  },

  async updateProfile(input: ProfileInput): Promise<UserProfile> {
    // 清理兴趣标签中的空白项与重复项后再校验保存
    const interests = Array.from(
      new Set((input.interests ?? []).map((item) => item.trim()).filter((item) => item.length > 0)),
    );
    const parsed = parseWithSchema(profileSchema, { ...input, interests });
    const current = await profileService.getProfile();
    const next: UserProfile = {
      ...current,
      nickname: parsed.nickname,
      bio: parsed.bio,
      interests: parsed.interests,
      updatedAt: nowIso(),
    };
    try {
      await userRepo.setProfile(next);
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "保存个人资料失败", error);
    }
    return next;
  },

  /** 上传头像并保存到 files 表；旧头像不再被引用时清理 */
  async uploadAvatar(file: File): Promise<UserProfile> {
    const stored = await processAndStoreImage(file);
    const current = await profileService.getProfile();
    const oldFileId = current.avatarFileId;
    const next: UserProfile = { ...current, avatarFileId: stored.id, updatedAt: nowIso() };
    try {
      await userRepo.setProfile(next);
    } catch (error) {
      await userRepo.deleteFile(stored.id).catch(() => undefined);
      throw new AppError("STORAGE_ERROR", "保存头像失败", error);
    }
    if (oldFileId && oldFileId !== stored.id) {
      await deleteFileIfUnreferenced(oldFileId);
    }
    return next;
  },

  async removeAvatar(): Promise<UserProfile> {
    const current = await profileService.getProfile();
    const oldFileId = current.avatarFileId;
    const next: UserProfile = { ...current, avatarFileId: undefined, updatedAt: nowIso() };
    await userRepo.setProfile(next);
    if (oldFileId) await deleteFileIfUnreferenced(oldFileId);
    return next;
  },

  async getStats(): Promise<ProfileStats> {
    const [logs, moments, projects, nodes, owned, templates] = await Promise.all([
      taskRepo.listLogs(),
      momentRepo.listMoments(),
      projectRepo.listProjects(),
      projectRepo.listNodes(),
      collectionRepo.listUserCollectibles(),
      collectionRepo.listTemplates(),
    ]);
    return {
      tasksCompleted: logs.filter((l) => l.action === "completed").length,
      moments: moments.length,
      projectsTotal: projects.length,
      projectsActive: projects.filter((p) => p.status === "active").length,
      projectsPaused: projects.filter((p) => p.status === "paused").length,
      projectsArchived: projects.filter((p) => p.status === "archived").length,
      nodesExplored: nodes.filter((n) => n.status === "explored").length,
      collectiblesOwned: owned.length,
      templatesTotal: templates.length,
    };
  },

  async getYearReview(year: number): Promise<YearReview> {
    const [moments, tags, momentTags, logs, owned, projects] = await Promise.all([
      momentRepo.listMoments(),
      momentRepo.listTags(),
      momentRepo.listMomentTags(),
      taskRepo.listLogs(),
      collectionRepo.listUserCollectibles(),
      projectRepo.listProjects(),
    ]);
    const yearMoments = moments.filter((m) => m.createdAt.slice(0, 4) === String(year));
    const months = Array.from({ length: 12 }, () => 0);
    for (const m of yearMoments) {
      const monthIndex = Number(m.createdAt.slice(5, 7)) - 1;
      if (monthIndex >= 0 && monthIndex < 12) months[monthIndex] += 1;
    }
    const momentIds = new Set(yearMoments.map((m) => m.id));
    const tagMap = new Map(tags.map((t) => [t.id, t.name]));
    const tagCounts = new Map<string, number>();
    for (const link of momentTags) {
      if (!momentIds.has(link.momentId)) continue;
      const name = tagMap.get(link.tagId);
      if (!name) continue;
      tagCounts.set(name, (tagCounts.get(name) ?? 0) + 1);
    }
    const topTags: Array<{ name: string; count: number }> = Array.from(tagCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 5);
    const moodCounts = new Map<string, number>();
    for (const m of yearMoments) {
      if (!m.mood) continue;
      moodCounts.set(m.mood, (moodCounts.get(m.mood) ?? 0) + 1);
    }
    return {
      year,
      moments: yearMoments.length,
      topTags,
      moodCounts: Array.from(moodCounts.entries()).map(([mood, count]) => ({ mood, count })),
      tasksCompleted: logs.filter((l) => l.action === "completed" && l.createdAt.slice(0, 4) === String(year)).length,
      collectiblesObtained: owned.filter((o) => o.obtainedAt.slice(0, 4) === String(year)).length,
      archivedProjects: projects.filter((p) => p.status === "archived" && p.updatedAt.slice(0, 4) === String(year)).length,
      months,
    };
  },
};
