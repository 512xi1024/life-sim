import { describe, expect, it } from "vitest";
import { collectionService } from "../services/collectionService";
import { focusService } from "../services/focusService";
import { momentService } from "../services/momentService";
import { roomService } from "../services/roomService";
import { taskService } from "../services/taskService";
import { todayKey } from "../domain/date";
import { expectAppError } from "../test/helpers";

describe("collectionService：收藏图鉴与解锁记录", () => {
  it("内置模板与规则完整，未获得时详情包含规则进度", async () => {
    const templates = await collectionService.getTemplates();
    // 16 个基础模板 + 16 个奖励套装藏品（鸟类/花卉/星辰/时光卡各 4）+ 9 件家具 = 41
    expect(templates).toHaveLength(41);
    expect(new Set(templates.map((t) => t.id)).size).toBe(41);
    const rules = await collectionService.getRules();
    expect(rules).toHaveLength(13);

    const detail = await collectionService.getCollectibleDetail("c_mug");
    expect(detail?.owned).toBeUndefined();
    expect(detail?.rule?.id).toBe("rule_first_steps");
    expect(detail?.source).toBeUndefined();
    expect(await collectionService.getCollectibleDetail("c_missing")).toBeNull();

    const progress = await collectionService.getUserCollectibles();
    expect(progress).toHaveLength(0);
  });

  it("手动获得（好友纪念品等）与个人故事；重复获得报错；移除记录后可按规则重新解锁", async () => {
    const envelope = await collectionService.obtainCollectible("c_envelope", {
      sourceType: "manual",
      sourceId: "friend_lin",
    });
    expect(envelope.templateId).toBe("c_envelope");
    expect(envelope.sourceType).toBe("manual");
    await expectAppError(collectionService.obtainCollectible("c_envelope"), "ALREADY_UNLOCKED");
    await expectAppError(collectionService.obtainCollectible("c_missing"), "NOT_FOUND");

    await collectionService.updatePersonalStory(envelope.id, "第一封来自好友的信。");
    let detail = await collectionService.getCollectibleDetail("c_envelope");
    expect(detail?.owned?.personalStory).toBe("第一封来自好友的信。");
    expect(detail?.source?.label).toContain("好友");
    await expectAppError(collectionService.updatePersonalStory(envelope.id, "x".repeat(1001)), "VALIDATION_ERROR");
    await expectAppError(collectionService.updatePersonalStory("uc_missing", "x"), "NOT_FOUND");

    await collectionService.deleteCollectibleRecord(envelope.id);
    detail = await collectionService.getCollectibleDetail("c_envelope");
    expect(detail?.owned).toBeUndefined();
    await expectAppError(collectionService.deleteCollectibleRecord(envelope.id), "NOT_FOUND");

    // 修改1：通过番茄钟专注解锁晨间马克杯，移除记录后再次专注可重新解锁（直接划掉不再解锁）
    for (let i = 0; i < 3; i += 1) {
      const task = await taskService.createTask({ title: `小事 ${i}`, category: "life", dueDate: todayKey() });
      await focusService.recordCompletedFocus({
        taskId: task.id,
        startedAt: "2026-12-26T03:00:00.000Z",
        endedAt: "2026-12-26T03:25:00.000Z",
        durationMs: 25 * 60 * 1000,
      });
    }
    const mug = (await collectionService.getUserCollectibles()).find((o) => o.templateId === "c_mug");
    expect(mug).toBeDefined();
    expect(mug?.sourceType).toBe("task");
    await collectionService.deleteCollectibleRecord(mug!.id);
    expect((await collectionService.getCollectibleDetail("c_mug"))?.owned).toBeUndefined();

    const extra = await taskService.createTask({ title: "再专注一件小事", category: "life", dueDate: todayKey() });
    await focusService.recordCompletedFocus({
      taskId: extra.id,
      startedAt: "2026-12-26T03:30:00.000Z",
      endedAt: "2026-12-26T03:55:00.000Z",
      durationMs: 25 * 60 * 1000,
    });
    const unlockedAgain = await collectionService.getUserCollectibles();
    expect(unlockedAgain.filter((o) => o.templateId === "c_mug")).toHaveLength(1);
    expect(unlockedAgain.find((o) => o.templateId === "c_mug")?.sourceId).toBe(extra.id);

    // 已手动拥有的收藏品在规则达成时不会被重复添加，也不会造成第二条记录
    await collectionService.obtainCollectible("c_map", { sourceType: "manual" });
    await momentService.createMoment({ content: "第一条" });
    await momentService.createMoment({ content: "第二条" });
    const maps = (await collectionService.getUserCollectibles()).filter((o) => o.templateId === "c_map");
    expect(maps).toHaveLength(1);
    expect(maps[0].sourceType).toBe("manual");
  });
});

describe("roomService：房间摆放", () => {
  it("摆放、移动、替换与收回：一个展示位只放一件，一件收藏品只占一个位置", async () => {
    const mug = await collectionService.obtainCollectible("c_mug", { sourceType: "manual" });
    const lamp = await collectionService.obtainCollectible("c_lamp", { sourceType: "manual" });
    const plant = await collectionService.obtainCollectible("c_plant", { sourceType: "manual" });
    expect(await roomService.getRoomItems()).toHaveLength(0);

    // 马克杯可放桌面或架子；台灯只能放桌面；绿植可放地面/桌面/窗台
    await roomService.placeItem({ slotId: "desk_1", collectibleId: mug.id });
    let items = await roomService.getRoomItems();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ slotId: "desk_1", collectibleId: mug.id });

    // 同一收藏品换到另一处台面：只是移动，不产生第二条记录
    await roomService.placeItem({ slotId: "desk_2", collectibleId: mug.id });
    items = await roomService.getRoomItems();
    expect(items).toHaveLength(1);
    expect(items[0].slotId).toBe("desk_2");

    // 台灯放桌面
    await roomService.placeItem({ slotId: "desk_1", collectibleId: lamp.id });
    expect(await roomService.getRoomItems()).toHaveLength(2);

    // 马克杯放回桌面 → 替换掉桌面上的台灯；台灯回到收藏图鉴但不在房间中
    await roomService.placeItem({ slotId: "desk_1", collectibleId: mug.id });
    items = await roomService.getRoomItems();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ slotId: "desk_1", collectibleId: mug.id });
    expect((await collectionService.getUserCollectibles()).map((o) => o.templateId).sort()).toEqual([
      "c_lamp",
      "c_mug",
      "c_plant",
    ]);

    // 另一个收藏品放到被占用的桌面 → 替换
    await roomService.placeItem({ slotId: "desk_1", collectibleId: plant.id });
    expect(await roomService.getRoomItems()).toHaveLength(1);
    expect((await roomService.getRoomItems())[0].collectibleId).toBe(plant.id);

    // 收回
    await roomService.removeItem("desk_1");
    expect(await roomService.getRoomItems()).toHaveLength(0);
    await roomService.removeItem("desk_1"); // 幂等
    // 收回后收藏品仍在
    expect(await collectionService.getUserCollectibles()).toHaveLength(3);
  });

  it("摆放校验：未获得、展示位不匹配、展示位不存在、更新不存在的记录", async () => {
    const lamp = await collectionService.obtainCollectible("c_lamp", { sourceType: "manual" });
    expect(lamp.id).toBeTruthy();

    await expectAppError(
      roomService.placeItem({ slotId: "floor_1", collectibleId: lamp.id }),
      "SLOT_MISMATCH",
    );
    await expectAppError(
      roomService.placeItem({ slotId: "missing_slot", collectibleId: lamp.id }),
      "VALIDATION_ERROR",
    );
    await expectAppError(
      roomService.placeItem({ slotId: "desk_1", collectibleId: "uc_not_owned" }),
      "NOT_OBTAINED",
    );
    // 尚未获得的收藏品不能用伪造 id 摆放
    await expectAppError(
      roomService.placeItem({ slotId: "window_1", collectibleId: "uc_fake" }),
      "NOT_OBTAINED",
    );
    await expectAppError(
      roomService.updateRoomItem("room_missing", { slotId: "desk_1" }),
      "NOT_FOUND",
    );
    expect(await roomService.getRoomItems()).toHaveLength(0);
  });

  it("从图鉴移除收藏记录时，会同时从房间收回对应摆放", async () => {
    const mug = await collectionService.obtainCollectible("c_mug", { sourceType: "manual" });
    await roomService.placeItem({ slotId: "desk_1", collectibleId: mug.id });
    await collectionService.removeCollectible(mug.id);
    expect(await roomService.getRoomItems()).toHaveLength(0);
    // removeCollectible 只是从房间收回，收藏品仍保留在图鉴中
    expect(await collectionService.getUserCollectibles()).toHaveLength(1);

    // 再次摆放，然后用 deleteCollectibleRecord 移除图鉴记录 → 房间摆放也被收回
    await collectionService.placeCollectible(mug.id, "desk_2");
    expect(await roomService.getRoomItems()).toHaveLength(1);
    await collectionService.deleteCollectibleRecord(mug.id);
    expect(await roomService.getRoomItems()).toHaveLength(0);
    expect(await collectionService.getUserCollectibles()).toHaveLength(0);
  });

  it("整份保存布置：按草稿整体替换，校验失败不改动已有摆放，空草稿清空房间", async () => {
    const mug = await collectionService.obtainCollectible("c_mug", { sourceType: "manual" });
    const lamp = await collectionService.obtainCollectible("c_lamp", { sourceType: "manual" });
    const chair = await collectionService.obtainCollectible("c_furn_chair", { sourceType: "manual" });
    await roomService.placeItem({ slotId: "desk_1", collectibleId: mug.id });

    await roomService.saveLayout([
      { slotId: "desk_2", collectibleId: mug.id },
      { slotId: "desk_1", collectibleId: lamp.id },
      { slotId: "floor_1", collectibleId: chair.id },
    ]);
    const saved = await roomService.getRoomItems();
    expect(saved.map((item) => item.slotId).sort()).toEqual(["desk_1", "desk_2", "floor_1"]);

    // 同一件收藏品出现在两个展示位 → 校验失败，已有布置保持不变
    await expectAppError(
      roomService.saveLayout([
        { slotId: "desk_1", collectibleId: mug.id },
        { slotId: "desk_2", collectibleId: mug.id },
      ]),
      "VALIDATION_ERROR",
    );
    // 展示位类型不匹配
    await expectAppError(
      roomService.saveLayout([{ slotId: "desk_1", collectibleId: chair.id }]),
      "SLOT_MISMATCH",
    );
    // 未获得 / 不存在的展示位
    await expectAppError(
      roomService.saveLayout([{ slotId: "floor_2", collectibleId: "uc_missing" }]),
      "NOT_OBTAINED",
    );
    await expectAppError(
      roomService.saveLayout([{ slotId: "missing_slot", collectibleId: mug.id }]),
      "VALIDATION_ERROR",
    );
    expect((await roomService.getRoomItems()).map((item) => item.slotId).sort()).toEqual([
      "desk_1",
      "desk_2",
      "floor_1",
    ]);

    // 空草稿 = 清空房间
    await roomService.saveLayout([]);
    expect(await roomService.getRoomItems()).toHaveLength(0);
  });
});
