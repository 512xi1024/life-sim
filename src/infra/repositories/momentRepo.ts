import { getDb } from "../db";
import type { Moment, MomentImage, MomentProject, MomentTag, Tag } from "../../types";

export const momentRepo = {
  async listMoments(): Promise<Moment[]> {
    return getDb().moments.toArray();
  },
  async getMoment(id: string): Promise<Moment | undefined> {
    return getDb().moments.get(id);
  },
  async addMoment(moment: Moment): Promise<void> {
    await getDb().moments.add(moment);
  },
  async putMoment(moment: Moment): Promise<void> {
    await getDb().moments.put(moment);
  },
  async deleteMoment(id: string): Promise<void> {
    await getDb().moments.delete(id);
  },

  async listImages(momentId?: string): Promise<MomentImage[]> {
    const rows = momentId
      ? await getDb().momentImages.where("momentId").equals(momentId).toArray()
      : await getDb().momentImages.toArray();
    return rows.sort((a, b) => a.sortOrder - b.sortOrder);
  },
  async addImage(image: MomentImage): Promise<void> {
    await getDb().momentImages.add(image);
  },
  async deleteImagesByMoment(momentId: string): Promise<void> {
    await getDb().momentImages.where("momentId").equals(momentId).delete();
  },

  async listTags(): Promise<Tag[]> {
    return getDb().tags.toArray();
  },
  async getTag(id: string): Promise<Tag | undefined> {
    return getDb().tags.get(id);
  },
  async findTagByName(name: string): Promise<Tag | undefined> {
    return getDb().tags.where("name").equals(name).first();
  },
  async addTag(tag: Tag): Promise<void> {
    await getDb().tags.add(tag);
  },
  async deleteTag(id: string): Promise<void> {
    await getDb().tags.where("id").equals(id).delete();
  },
  async listMomentTags(momentId?: string): Promise<MomentTag[]> {
    if (momentId) return getDb().momentTags.where("momentId").equals(momentId).toArray();
    return getDb().momentTags.toArray();
  },
  async addMomentTag(link: MomentTag): Promise<void> {
    await getDb().momentTags.put(link);
  },
  async deleteMomentTagsByMoment(momentId: string): Promise<void> {
    await getDb().momentTags.where("momentId").equals(momentId).delete();
  },
  async deleteMomentTagsByTag(tagId: string): Promise<void> {
    await getDb().momentTags.where("tagId").equals(tagId).delete();
  },

  async listMomentProjects(momentId?: string): Promise<MomentProject[]> {
    if (momentId) return getDb().momentProjects.where("momentId").equals(momentId).toArray();
    return getDb().momentProjects.toArray();
  },
  async addMomentProject(link: MomentProject): Promise<void> {
    await getDb().momentProjects.put(link);
  },
  async deleteMomentProjectsByMoment(momentId: string): Promise<void> {
    await getDb().momentProjects.where("momentId").equals(momentId).delete();
  },
  async deleteMomentProjectsByProject(projectId: string): Promise<void> {
    await getDb().momentProjects.where("projectId").equals(projectId).delete();
  },
};
