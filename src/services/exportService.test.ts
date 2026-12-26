import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { todayKey } from "../domain/date";
import { getDb } from "../infra/db";
import { collectionService } from "../services/collectionService";
import {
  backupFileName,
  exportBackupBlob,
  importBackup,
  inspectBackup,
} from "../services/exportService";
import { friendService } from "../services/friendService";
import { momentService } from "../services/momentService";
import { profileService } from "../services/profileService";
import { projectService } from "../services/projectService";
import { roomService } from "../services/roomService";
import { taskService } from "../services/taskService";
import { DB_VERSION } from "../types";
import { expectAppError, pngFile } from "../test/helpers";

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

async function exportedBackup(): Promise<{ zipBytes: Uint8Array; entries: Record<string, Uint8Array>; manifest: any }> {
  const zipBytes = await bytesOf(await exportBackupBlob());
  const entries = unzipSync(zipBytes);
  const manifest = JSON.parse(strFromU8(entries["backup.json"]));
  return { zipBytes, entries, manifest };
}

function buildZip(entries: Record<string, Uint8Array>): Uint8Array {
  return zipSync(entries, { level: 0 });
}

function withManifest(manifest: unknown, extraEntries: Record<string, Uint8Array> = {}): Uint8Array {
  return buildZip({ "backup.json": strToU8(JSON.stringify(manifest)), ...extraEntries });
}

describe("exportService：ZIP 备份导出与导入", () => {
  it("导出包含 backup.json 与 files/<id>，检查预览只读不改数据，导入可完整恢复", async () => {
    // 准备有代表性的数据：图片瞬间、已完成任务、收藏品与房间摆放、档案修改
    const fileId = await momentService.uploadImage(pngFile("memory.png"));
    const moment = await momentService.createMoment({
      title: "备份前的瞬间",
      content: "这一天值得被记住",
      mood: "happy",
      tagNames: ["纪念"],
      fileIds: [fileId],
    });
    const task = await taskService.createTask({ title: "备份前的任务", category: "life", dueDate: todayKey() });
    await taskService.completeTask(task.id);
    await friendService.claimGift("msg_lin_2");
    const envelope = (await collectionService.getUserCollectibles()).find((o) => o.templateId === "c_envelope")!;
    await roomService.placeItem({ slotId: "desk_1", collectibleId: envelope.id });
    await profileService.updateProfile({ nickname: "备份里的我", bio: "记得导出", interests: ["散步"] });

    const { zipBytes, entries, manifest } = await exportedBackup();
    expect(manifest.format).toBe("life-sim-backup");
    expect(manifest.dbVersion).toBe(DB_VERSION);
    expect(entries[`files/${fileId}`]).toBeDefined();
    expect(strFromU8(entries[`files/${fileId}`])).toBe(strFromU8(new Uint8Array(await (await pngFile()).arrayBuffer())));
    expect(manifest.data.files.map((f: { id: string }) => f.id)).toEqual([fileId]);
    expect(manifest.data.files[0].path).toBe(`files/${fileId}`);

    // 检查阶段：仅预览，不改动当前数据
    const before = await inspectBackup(new Blob([zipBytes as BlobPart]));
    expect(before.counts.tasks).toBe(1);
    expect(before.counts.moments).toBe(1);
    expect(before.counts.files).toBe(1);
    expect(before.counts.userCollectibles).toBe(1);
    expect(before.counts.roomItems).toBe(1);
    expect(before.counts.friends).toBe(3);
    expect(before.fileCount).toBe(1);
    expect(before.totalFileBytes).toBeGreaterThan(0);
    expect(before.warnings).toEqual([]);
    expect((await getDb().tasks.toArray()).map((t) => t.title)).toEqual(["备份前的任务"]);

    // 改动/删除当前数据
    await momentService.deleteMoment(moment.id);
    await taskService.createTask({ title: "备份后新增", category: "work" });
    await roomService.removeItem("desk_1");
    await profileService.updateProfile({ nickname: "被改掉的名字", bio: "", interests: [] });
    await getDb().friends.clear(); // 模拟意外丢失好友表

    // 导入恢复
    const summary = await importBackup(zipBytes);
    expect(summary.counts.tasks).toBe(1);
    expect(summary.counts.moments).toBe(1);

    const tasks = await taskService.getTasks();
    expect(tasks.map((t) => t.title)).toEqual(["备份前的任务"]);
    expect(tasks[0].status).toBe("completed");
    expect(await taskService.getTaskLogs(tasks[0].id)).toHaveLength(1);

    const restoredMoment = await momentService.getMomentDetail(moment.id);
    expect(restoredMoment?.moment.title).toBe("备份前的瞬间");
    expect(restoredMoment?.moment.mood).toBe("happy");
    expect(restoredMoment?.images.map((i) => i.fileId)).toEqual([fileId]);
    expect(restoredMoment?.tags.map((t) => t.name)).toEqual(["纪念"]);
    const stored = await getDb().files.get(fileId);
    expect(stored?.type).toBe("image/png");
    expect(stored?.size).toBe((await pngFile()).size);
    expect(new Uint8Array(await stored!.blob.arrayBuffer())).toEqual(new Uint8Array(await (await pngFile()).arrayBuffer()));

    const restoredProfile = await profileService.getProfile();
    expect(restoredProfile.nickname).toBe("备份里的我");
    expect(restoredProfile.interests).toEqual(["散步"]);

    const roomItems = await roomService.getRoomItems();
    expect(roomItems).toHaveLength(1);
    expect(roomItems[0]).toMatchObject({ slotId: "desk_1", collectibleId: envelope.id });
    const restoredOwned = await collectionService.getUserCollectibles();
    expect(restoredOwned.map((o) => o.templateId)).toEqual(["c_envelope"]);

    // 导入后自动补齐内置模板/好友，不产生重复
    expect(await collectionService.getTemplates()).toHaveLength(38);
    expect(await friendService.getFriends()).toHaveLength(3);
    expect(await getDb().collectibleTemplates.count()).toBe(38);

    // 导入后的数据可以再次导出并保持一致
    const again = await inspectBackup(await exportBackupBlob());
    expect(again.counts.tasks).toBe(1);
    expect(again.counts.moments).toBe(1);
    expect(again.counts.files).toBe(1);

    expect(backupFileName()).toMatch(/^life-sim-backup-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.zip$/);
  });

  it("拒绝损坏、非备份、缺少字段、旧/新版本不兼容与缺图片的备份", async () => {
    const fileId = await momentService.uploadImage(pngFile("keep.png"));
    await momentService.createMoment({ content: "带图片的现有瞬间", fileIds: [fileId] });
    const { entries, manifest } = await exportedBackup();

    await expectAppError(inspectBackup(new Uint8Array([1, 2, 3, 4])), "BACKUP_INVALID");
    await expectAppError(inspectBackup(buildZip({ "readme.txt": strToU8("hi") })), "BACKUP_INVALID");
    await expectAppError(inspectBackup(buildZip({ "backup.json": strToU8("{not json") })), "BACKUP_INVALID");

    await expectAppError(
      inspectBackup(withManifest({ ...manifest, format: "something-else" })),
      "BACKUP_INVALID",
    );
    await expectAppError(
      inspectBackup(withManifest({ ...manifest, dbVersion: DB_VERSION + 1 })),
      "BACKUP_VERSION_UNSUPPORTED",
    );
    // 更高版本的备份同样不能导入
    await expectAppError(
      importBackup(withManifest({ ...manifest, dbVersion: DB_VERSION + 1 })),
      "BACKUP_VERSION_UNSUPPORTED",
    );

    const missingTable = JSON.parse(JSON.stringify(manifest));
    delete missingTable.data.moments;
    await expectAppError(inspectBackup(withManifest(missingTable)), "BACKUP_INVALID");

    const badRecord = JSON.parse(JSON.stringify(manifest));
    badRecord.data.tasks = [
      {
        id: "task_bad",
        title: "",
        category: "life",
        status: "pending",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ];
    await expectAppError(inspectBackup(withManifest(badRecord)), "BACKUP_INVALID");

    const badRoom = JSON.parse(JSON.stringify(manifest));
    badRoom.data.roomItems = [{ id: "room_x", slotId: "desk_1", collectibleId: "uc_x" }];
    await expectAppError(inspectBackup(withManifest(badRoom)), "BACKUP_INVALID");

    const missingFileEntry: Record<string, Uint8Array> = {
      "backup.json": entries["backup.json"],
    };
    await expectAppError(inspectBackup(buildZip(missingFileEntry)), "BACKUP_INVALID");

    // 以上失败都不应改动现有数据
    expect(await getDb().moments.count()).toBe(1);
    expect((await momentService.getMoments())[0].content).toBe("带图片的现有瞬间");
    expect(await getDb().files.count()).toBe(1);
  });

  it("检查时会过滤无效房间摆放并给出提示，且预览不改动现有数据", async () => {
    const fileId = await momentService.uploadImage(pngFile("a.png"));
    await momentService.createMoment({ content: "带图", fileIds: [fileId] });
    await friendService.claimGift("msg_lin_2");
    const envelope = (await collectionService.getUserCollectibles())[0];
    await roomService.placeItem({ slotId: "desk_1", collectibleId: envelope.id });

    const { manifest, entries: originalEntries } = await exportedBackup();
    const tampered = JSON.parse(JSON.stringify(manifest));
    tampered.data.roomItems.push({
      id: "room_ghost_slot",
      slotId: "no_such_slot",
      collectibleId: envelope.id,
      placedAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    tampered.data.roomItems.push({
      id: "room_ghost_item",
      slotId: "shelf_1",
      collectibleId: "uc_missing",
      placedAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const entries: Record<string, Uint8Array> = {
      "backup.json": strToU8(JSON.stringify(tampered)),
      [`files/${fileId}`]: originalEntries[`files/${fileId}`],
    };
    const summary = await inspectBackup(buildZip(entries));
    expect(summary.counts.roomItems).toBe(1);
    expect(summary.warnings).toHaveLength(2);
    // 预览不修改数据：当前仍保留原本的一条摆放
    expect(await roomService.getRoomItems()).toHaveLength(1);
  });

  it("导入失败时整事务回滚：既不写入半套数据，也不破坏现有数据", async () => {
    // 当前设备现有数据（必须在失败导入后原样保留）
    const keepTask = await taskService.createTask({ title: "现有任务", category: "life" });
    await friendService.claimGift("msg_lin_2");
    const envelope = (await collectionService.getUserCollectibles())[0];
    await roomService.placeItem({ slotId: "desk_1", collectibleId: envelope.id });

    // 构造一份校验能通过、但写入时会触发唯一索引冲突的备份（两条记录占用同一展示位）
    const { manifest } = await exportedBackup();
    const broken = JSON.parse(JSON.stringify(manifest));
    broken.data.tasks = [
      {
        id: "task_from_backup",
        title: "备份里的任务",
        category: "life",
        status: "pending",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ];
    const baseItem = broken.data.roomItems[0];
    broken.data.roomItems = [
      { ...baseItem, id: "room_dup_1", slotId: "desk_1", collectibleId: envelope.id },
      { ...baseItem, id: "room_dup_2", slotId: "desk_1", collectibleId: envelope.id },
    ];

    // 先预览是可以通过的（结构校验通过）
    const preview = await inspectBackup(withManifest(broken));
    expect(preview.counts.tasks).toBe(1);
    expect(preview.counts.roomItems).toBe(2);

    await expectAppError(importBackup(withManifest(broken)), "STORAGE_ERROR");

    // 回滚验证：事务中清空/写入的内容都被撤销，原数据完整保留
    const tasks = await taskService.getTasks();
    expect(tasks.map((t) => t.id)).toEqual([keepTask.id]);
    expect(await taskService.getTask("task_from_backup")).toBeNull();
    const roomItems = await roomService.getRoomItems();
    expect(roomItems).toHaveLength(1);
    expect(roomItems[0].id).not.toBe("room_dup_1");
    expect((await friendService.getFriends()).map((f) => f.id).sort()).toEqual([
      "friend_lin",
      "friend_mumu",
      "friend_zhou",
    ]);
  });

  it("空数据（仅内置内容）也能正常导出与导入", async () => {
    const blob = await exportBackupBlob();
    const summary = await inspectBackup(blob);
    expect(summary.counts.tasks).toBe(0);
    expect(summary.counts.moments).toBe(0);
    expect(summary.fileCount).toBe(0);
    expect(summary.counts.projects).toBe(1); // 示例项目
    const imported = await importBackup(blob);
    expect(imported.counts.collectibleTemplates).toBe(38);
    expect(await projectService.getProjects()).toHaveLength(1);
  });
});
