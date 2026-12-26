import { describe, expect, it } from "vitest";
import { addDays } from "date-fns";
import { toDateKey, todayKey } from "../domain/date";
import { getDb } from "../infra/db";
import { collectionService } from "../services/collectionService";
import { momentService } from "../services/momentService";
import { profileService } from "../services/profileService";
import { projectService } from "../services/projectService";
import { expectAppError, pngFile } from "../test/helpers";

function offsetKey(days: number, base = todayKey()): string {
  return toDateKey(addDays(new Date(`${base}T00:00:00`), days));
}

describe("momentService：生活瞬间", () => {
  it("上传图片、创建瞬间并关联标签/项目/图片；按关键词、标签、项目、日期筛选", async () => {
    const project = await projectService.createProject({ title: "周末散步地图" });
    const fileId = await momentService.uploadImage(pngFile("walk.png"));
    expect((await getDb().files.get(fileId))?.type).toBe("image/png");

    const first = await momentService.createMoment({
      title: "河边散步",
      content: "风很轻，看到一只白鹭",
      mood: " peaceful ",
      location: "滨江步道",
      createdAt: "2026-03-01T10:00:00.000Z",
      tagNames: ["#散步", "散步", " 春天 "],
      projectIds: [project.id],
      fileIds: [fileId],
    });
    const second = await momentService.createMoment({
      content: "#电影 夜场，看完一路走回家",
      createdAt: "2026-04-02T22:00:00.000Z",
      tagNames: ["电影", "散步"],
    });
    await momentService.createMoment({
      content: "五月的清晨",
      createdAt: "2026-05-03T08:00:00.000Z",
    });

    const detail = await momentService.getMomentDetail(first.id);
    expect(detail?.moment.content).toBe("风很轻，看到一只白鹭");
    expect(detail?.moment.location).toBe("滨江步道");
    expect(detail?.images.map((i) => i.fileId)).toEqual([fileId]);
    expect(new Set(detail?.tags.map((t) => t.name))).toEqual(new Set(["春天", "散步"]));
    expect(detail?.projectIds).toEqual([project.id]);

    // 标签复用：两个瞬间共享「散步」
    const walkTag = detail!.tags.find((t) => t.name === "散步")!;
    const secondDetail = await momentService.getMomentDetail(second.id);
    expect(secondDetail?.tags.some((t) => t.id === walkTag.id)).toBe(true);

    const all = await momentService.getMomentEntries();
    expect(all.map((e) => e.moment.id)).toEqual([thirdIdOf(all), second.id, first.id]);
    expect(await momentService.getMomentEntries({ keyword: "白鹭" })).toHaveLength(1);
    expect(await momentService.getMomentEntries({ keyword: "散步" })).toHaveLength(2);
    expect((await momentService.getMomentEntries({ tagId: walkTag.id })).map((e) => e.moment.id)).toEqual([
      second.id,
      first.id,
    ]);
    expect((await momentService.getMomentEntries({ projectId: project.id })).map((e) => e.moment.id)).toEqual([
      first.id,
    ]);
    expect(
      (await momentService.getMomentEntries({ dateFrom: "2026-04-01", dateTo: "2026-04-30" })).map((e) => e.moment.id),
    ).toEqual([second.id]);
    expect(await momentService.getMomentEntries({ keyword: "不存在的词" })).toHaveLength(0);
    expect(await momentService.getMomentEntries({ projectId: "proj_missing" })).toHaveLength(0);

    expect((await momentService.getTags()).map((t) => t.name).sort()).toEqual(["电影", "春天", "散步"].sort());
  });

  it("输入校验：至少要有文字或图片，图片数量与标签数量上限、无效项目", async () => {
    await expectAppError(momentService.createMoment({}), "VALIDATION_ERROR");
    await expectAppError(momentService.createMoment({ content: "   " }), "VALIDATION_ERROR");
    await expectAppError(
      momentService.createMoment({ content: "x", tagNames: Array.from({ length: 11 }, (_, i) => `t${i}`) }),
      "VALIDATION_ERROR",
    );
    await expectAppError(
      momentService.createMoment({ content: "x", projectIds: ["proj_missing"] }),
      "NOT_FOUND",
    );
    await expectAppError(
      momentService.createMoment({ content: "x", fileIds: ["file_missing"] }),
      "NOT_FOUND",
    );
    await expectAppError(momentService.createMoment({ content: "x", createdAt: "not-a-date" }), "VALIDATION_ERROR");
    // 创建失败时不会留下半条记录
    expect(await momentService.getMoments()).toHaveLength(0);
  });

  it("编辑瞬间：替换图片时清理不再引用的文件，失败时事务回滚", async () => {
    const f1 = await momentService.uploadImage(pngFile("1.png"));
    const f2 = await momentService.uploadImage(pngFile("2.png"));
    const f3 = await momentService.uploadImage(pngFile("3.png"));
    const moment = await momentService.createMoment({
      content: "原来的文字",
      tagNames: ["旧标签"],
      fileIds: [f1, f2],
    });

    const updated = await momentService.updateMoment(moment.id, {
      content: "更新后的文字",
      tagNames: ["新标签"],
      fileIds: [f2, f3],
    });
    expect(updated.content).toBe("更新后的文字");
    const detail = await momentService.getMomentDetail(moment.id);
    expect(detail?.images.map((i) => i.fileId)).toEqual([f2, f3]);
    expect(detail?.tags.map((t) => t.name)).toEqual(["新标签"]);
    // f1 不再被引用 → 文件已删除；f2 仍保留
    expect(await getDb().files.get(f1)).toBeUndefined();
    expect(await getDb().files.get(f2)).toBeDefined();
    expect(await getDb().files.get(f3)).toBeDefined();

    // 更新失败（项目不存在）→ 文字与图片都不变
    await expectAppError(
      momentService.updateMoment(moment.id, { content: "不应保存", projectIds: ["proj_missing"] }),
      "NOT_FOUND",
    );
    const afterFail = await momentService.getMomentDetail(moment.id);
    expect(afterFail?.moment.content).toBe("更新后的文字");
    expect(afterFail?.images.map((i) => i.fileId)).toEqual([f2, f3]);

    // 清空所有文字/图片需要至少保留一项
    await expectAppError(momentService.updateMoment(moment.id, { title: "", content: "", fileIds: [] }), "VALIDATION_ERROR");
    expect(await momentService.updateMoment(moment.id, { content: "" })).toBeTruthy();
  });

  it("删除瞬间：清理独有图片，共享图片保留到最后一条引用消失", async () => {
    const shared = await momentService.uploadImage(pngFile("shared.png"));
    const onlyA = await momentService.uploadImage(pngFile("a.png"));
    const a = await momentService.createMoment({ content: "A", fileIds: [shared, onlyA] });
    const b = await momentService.createMoment({ content: "B", fileIds: [shared] });

    await momentService.deleteMoment(a.id);
    expect(await momentService.getMomentDetail(a.id)).toBeNull();
    expect(await getDb().files.get(onlyA)).toBeUndefined();
    expect(await getDb().files.get(shared)).toBeDefined();

    await momentService.deleteMoment(b.id);
    expect(await getDb().files.get(shared)).toBeUndefined();
    await expectAppError(momentService.deleteMoment(b.id), "NOT_FOUND");
  });
});

describe("momentService：图片规则与解锁", () => {
  it("图片类型、空文件、10MB 上限与最大 9 张校验；被引用/头像使用的图片不能直接删除", async () => {
    await expectAppError(
      momentService.uploadImage(new File([new Uint8Array([1, 2, 3])], "a.gif", { type: "image/gif" })),
      "UNSUPPORTED_FILE_TYPE",
    );
    await expectAppError(
      momentService.uploadImage(new File([], "empty.png", { type: "image/png" })),
      "UNSUPPORTED_FILE_TYPE",
    );
    await expectAppError(
      momentService.uploadImage(
        new File([new Uint8Array(10 * 1024 * 1024 + 1)], "huge.jpg", { type: "image/jpeg" }),
      ),
      "FILE_TOO_LARGE",
    );

    const fileIds: string[] = [];
    for (let i = 0; i < 10; i += 1) fileIds.push(await momentService.uploadImage(pngFile(`${i}.png`)));
    await expectAppError(momentService.createMoment({ content: "太多图", fileIds }), "VALIDATION_ERROR");

    const moment = await momentService.createMoment({ content: "一张图", fileIds: [fileIds[0]] });
    await expectAppError(momentService.deleteImage(fileIds[0]), "CONFLICT");
    // 未被引用的图片可以删除
    await momentService.deleteImage(fileIds[1]);
    expect(await getDb().files.get(fileIds[1])).toBeUndefined();
    await expectAppError(momentService.deleteImage(fileIds[1]), "NOT_FOUND");

    // 头像图片也不能通过 deleteImage 删除
    await momentService.uploadImage(pngFile("avatar.png"));
    const saved = await profileService.uploadAvatar(pngFile("avatar.png"));
    const avatarFileId = saved.avatarFileId!;
    expect(avatarFileId).toBeTruthy();
    await expectAppError(momentService.deleteImage(avatarFileId), "CONFLICT");
    const profile = await profileService.getProfile();
    expect(profile.avatarFileId).toBe(avatarFileId);

    // 删除瞬间后，其图片应被 GC
    await momentService.deleteMoment(moment.id);
    expect(await getDb().files.get(fileIds[0])).toBeUndefined();
    // 头像文件仍在
    expect(await getDb().files.get(avatarFileId)).toBeDefined();
  });

  it("第 1 条带「电影」标签的瞬间解锁电影票根；第 2 条解锁手绘地图；第 3 条解锁旧相机；重复创建不重复获得", async () => {
    const first = await momentService.createMoment({ content: "看电影", tagNames: ["电影"] });
    let owned = await collectionService.getUserCollectibles();
    const ticket = owned.find((o) => o.templateId === "c_ticket");
    expect(ticket?.ruleId).toBe("rule_movie");
    expect(ticket?.sourceType).toBe("moment");
    expect(ticket?.sourceId).toBe(first.id);
    // 此时只有 1 条瞬间，不满足 moments_first(2) 与 moments_three(3)
    expect(owned.some((o) => o.templateId === "c_map")).toBe(false);

    await momentService.createMoment({ content: "第二天的日落" });
    owned = await collectionService.getUserCollectibles();
    expect(owned.find((o) => o.templateId === "c_map")?.ruleId).toBe("rule_moments_first");
    expect(owned.some((o) => o.templateId === "c_camera")).toBe(false);

    await momentService.createMoment({ content: "第三天的早餐" });
    owned = await collectionService.getUserCollectibles();
    expect(owned.find((o) => o.templateId === "c_camera")?.ruleId).toBe("rule_moments_three");
    // 各解锁一次
    expect(owned.filter((o) => o.templateId === "c_ticket")).toHaveLength(1);
    expect(owned.filter((o) => o.templateId === "c_map")).toHaveLength(1);

    // 删除一条瞬间不会收回已解锁的收藏品；再补一条也不会重复解锁
    const all = await momentService.getMoments();
    await momentService.deleteMoment(all[0].id);
    await momentService.createMoment({ content: "补一条" });
    owned = await collectionService.getUserCollectibles();
    expect(owned.filter((o) => o.templateId === "c_map")).toHaveLength(1);
    expect(owned.filter((o) => o.templateId === "c_camera")).toHaveLength(1);

    // 再补 3 条达到 6 条 → 拍立得相片
    await momentService.createMoment({ content: "补两条" });
    await momentService.createMoment({ content: "补三条" });
    await momentService.createMoment({ content: "补四条" });
    owned = await collectionService.getUserCollectibles();
    expect(owned.find((o) => o.templateId === "c_polaroid")?.ruleId).toBe("rule_moments_six");
    // 时间筛选边界
    expect(await momentService.getMomentEntries({ dateFrom: offsetKey(1) })).toHaveLength(0);
  });
});

function thirdIdOf(entries: { moment: { id: string; createdAt: string } }[]): string {
  return [...entries].sort((a, b) => a.moment.createdAt.localeCompare(b.moment.createdAt))[2].moment.id;
}
