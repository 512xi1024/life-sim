import { describe, expect, it } from "vitest";
import { todayKey } from "../domain/date";
import { getDb } from "../infra/db";
import { collectionService } from "../services/collectionService";
import { friendService, normalizeFriendCode } from "../services/friendService";
import { momentService } from "../services/momentService";
import { profileService } from "../services/profileService";
import { projectService } from "../services/projectService";
import { roomService } from "../services/roomService";
import { taskService } from "../services/taskService";
import { expectAppError, pngFile } from "../test/helpers";

describe("friendService：模拟好友、留言与互赠纪念品", () => {
  it("内置好友与留言可直接读取，好友房间摆放的是模板引用", async () => {
    const friends = await friendService.getFriends();
    expect(friends.map((f) => f.id).sort()).toEqual(["friend_lin", "friend_mumu", "friend_zhou"]);
    const lin = await friendService.getFriend("friend_lin");
    expect(lin?.name).toBe("小满");
    expect(lin?.roomItems.length).toBeGreaterThan(0);
    expect(await friendService.getFriend("friend_missing")).toBeNull();

    const messages = await friendService.getMessages("friend_lin");
    expect(messages.map((m) => m.id)).toContain("msg_lin_2");
    const gifts = await friendService.listFriendshipGifts();
    expect(gifts.map((g) => g.id).sort()).toEqual(["c_envelope", "c_photo_duo", "c_umbrella"]);
  });

  it("收下好友赠送的纪念品：只可收一次，收下后进入收藏并能摆进自己的房间", async () => {
    const result = await friendService.claimGift("msg_lin_2");
    expect(result.granted).toBe(true);
    expect(result.template.id).toBe("c_envelope");
    expect(result.collectible?.templateId).toBe("c_envelope");
    expect(result.collectible?.sourceType).toBe("manual");
    expect(result.collectible?.sourceId).toBe("friend_lin");
    expect(result.message?.giftClaimed).toBe(true);

    const owned = await collectionService.getUserCollectibles();
    expect(owned.map((o) => o.templateId)).toEqual(["c_envelope"]);

    // 再次收下同一份礼物会冲突，不能重复入库
    await expectAppError(friendService.claimGift("msg_lin_2"), "CONFLICT");
    await expectAppError(friendService.claimGift("msg_lin_1"), "NOT_FOUND");
    await expectAppError(friendService.claimGift("msg_missing"), "NOT_FOUND");

    // 收下的纪念品可摆放在适合自己的展示位（信封可放桌面）
    await roomService.placeItem({ slotId: "desk_1", collectibleId: owned[0].id });
    expect(await roomService.getRoomItems()).toHaveLength(1);
  });

  it("赠送友谊类纪念品：只能送出友谊类；首次赠送同时进入自己的收藏，再送不重复获得", async () => {
    const first = await friendService.sendGift("friend_zhou", "c_umbrella");
    expect(first.granted).toBe(true);
    expect(first.message?.from).toBe("me");
    expect(first.message?.giftTemplateId).toBe("c_umbrella");
    expect(first.message?.giftClaimed).toBe(false);

    const second = await friendService.sendGift("friend_zhou", "c_umbrella");
    expect(second.granted).toBe(false);
    expect(second.message?.giftClaimed).toBe(true);

    const owned = await collectionService.getUserCollectibles();
    expect(owned.filter((o) => o.templateId === "c_umbrella")).toHaveLength(1);
    expect(owned[0].sourceId).toBe("friend_zhou");

    // 不能赠送非友谊类收藏品，也不能送给不存在的好友/赠送不存在的模板
    await expectAppError(friendService.sendGift("friend_zhou", "c_mug"), "VALIDATION_ERROR");
    await expectAppError(friendService.sendGift("friend_missing", "c_umbrella"), "NOT_FOUND");
    await expectAppError(friendService.sendGift("friend_zhou", "c_missing"), "NOT_FOUND");

    // 送出的礼物留言不能再被自己“收下”
    await expectAppError(friendService.claimGift(first.message!.id), "VALIDATION_ERROR");

    // 已有 c_envelope 后，再把它送给其他好友：留言正常生成，但不会新增收藏
    await friendService.claimGift("msg_lin_2");
    const envelope = await friendService.sendGift("friend_mumu", "c_envelope");
    expect(envelope.granted).toBe(false);
    expect(envelope.message?.giftClaimed).toBe(true);
    const envelopes = (await collectionService.getUserCollectibles()).filter((o) => o.templateId === "c_envelope");
    expect(envelopes).toHaveLength(1);
  });

  it("留言：发帖校验、只能删除自己的留言", async () => {
    await expectAppError(friendService.postMessage("friend_zhou", "   "), "VALIDATION_ERROR");
    await expectAppError(friendService.postMessage("friend_zhou", "字".repeat(201)), "VALIDATION_ERROR");
    await expectAppError(friendService.postMessage("friend_missing", "你好"), "NOT_FOUND");

    const mine = await friendService.postMessage("friend_zhou", "  今晚一起看星星吗？  ");
    expect(mine.from).toBe("me");
    expect(mine.content).toBe("今晚一起看星星吗？");
    expect(mine.friendId).toBe("friend_zhou");

    const list = await friendService.getMessages("friend_zhou");
    expect(list.some((m) => m.id === mine.id)).toBe(true);

    // 好友留言不能被删除
    await expectAppError(friendService.deleteOwnMessage("msg_zhou_1"), "CONFLICT");
    await expectAppError(friendService.deleteOwnMessage("msg_missing"), "NOT_FOUND");

    await friendService.deleteOwnMessage(mine.id);
    expect((await friendService.getMessages("friend_zhou")).some((m) => m.id === mine.id)).toBe(false);
  });

  it("自定义好友：添加、自动欢迎留言、编辑资料与校验", async () => {
    const input = {
      name: "  阿青  ",
      avatarEmoji: "🐱",
      avatarColor: "#D8A68B",
      statusText: "  在窗边晒太阳  ",
      bio: "  喜欢烘焙和散步  ",
      interests: [" 烘焙 ", "散步"],
    };
    const created = await friendService.createFriend(input);
    expect(created.id).toMatch(/^friend_/);
    expect(created.custom).toBe(true);
    expect(created.name).toBe("阿青");
    expect(created.statusText).toBe("在窗边晒太阳");
    expect(created.interests).toEqual(["烘焙", "散步"]);
    expect(created.roomItems).toEqual([]);

    const welcome = await friendService.getMessages(created.id);
    expect(welcome).toHaveLength(1);
    expect(welcome[0].from).toBe("friend");
    expect(welcome[0].content).toContain("阿青");

    // 重名（忽略首尾空白）会冲突
    await expectAppError(friendService.createFriend({ ...input, name: " 阿青 " }), "CONFLICT");
    // 校验失败
    await expectAppError(friendService.createFriend({ ...input, name: "   " }), "VALIDATION_ERROR");
    await expectAppError(friendService.createFriend({ ...input, avatarColor: "red" }), "VALIDATION_ERROR");
    await expectAppError(
      friendService.createFriend({ ...input, interests: Array.from({ length: 9 }, (_, i) => `t${i}`) }),
      "VALIDATION_ERROR",
    );

    // 状态留空时使用默认文案
    const quiet = await friendService.createFriend({
      name: "阿木",
      avatarEmoji: "🌿",
      avatarColor: "#A8B99D",
      statusText: "",
      bio: "",
      interests: [],
    });
    expect(quiet.statusText).toBe("今天也在慢慢生活");

    // 编辑：保留 id 与原有留言；改成别人的名字会冲突
    const updated = await friendService.updateFriend(created.id, {
      name: "阿青同学",
      avatarEmoji: "🌻",
      avatarColor: "#8C9BB5",
      statusText: "在看书",
      bio: "最近在学陶艺",
      interests: ["陶艺"],
    });
    expect(updated.id).toBe(created.id);
    expect(updated.name).toBe("阿青同学");
    expect(updated.custom).toBe(true);
    expect(await friendService.getMessages(created.id)).toHaveLength(1);
    await expectAppError(friendService.updateFriend(created.id, { ...input, name: "阿木" }), "CONFLICT");
    await expectAppError(friendService.updateFriend("friend_missing", { ...input, name: "影子" }), "NOT_FOUND");
  });

  it("联机加好友（演示）：好友码稳定、查找、申请通过后加入列表并留欢迎留言", async () => {
    const myCode = await friendService.getMyFriendCode();
    expect(myCode).toMatch(/^MW-[A-Z0-9]{4}$/);
    expect(await friendService.getMyFriendCode()).toBe(myCode);

    // 自己的码不能加自己
    const self = await friendService.searchOnlinePlayer(myCode);
    expect(self.isSelf).toBe(true);
    await expectAppError(friendService.addOnlineFriend(myCode), "VALIDATION_ERROR");

    // 规范输入：小写、缺横线、前后空格都能识别
    const normalized = normalizeFriendCode(` ${myCode.toLowerCase().replace("mw-", "mw")} `);
    expect(normalized).toBe(myCode);

    // 推荐旅人：查到资料，发送申请后成为好友并生成欢迎留言
    const preview = await friendService.searchOnlinePlayer("mw9c4n");
    expect(preview.code).toBe("MW-9C4N");
    expect(preview.isSelf).toBe(false);
    expect(preview.alreadyFriend).toBe(false);
    expect(preview.player?.name).toBe("晚风");

    const added = await friendService.addOnlineFriend("mw-9c4n");
    expect(added.custom).toBe(true);
    expect(added.friendCode).toBe("MW-9C4N");
    expect(added.online).toBe(true);
    expect(added.name).toBe("晚风");
    const welcome = await friendService.getMessages(added.id);
    expect(welcome).toHaveLength(1);
    expect(welcome[0].from).toBe("friend");
    expect(welcome[0].content).toContain("晚风");

    // 已是好友：查找标记 alreadyFriend，重复申请冲突
    const again = await friendService.searchOnlinePlayer("MW-9C4N");
    expect(again.alreadyFriend).toBe(true);
    expect(again.player?.name).toBe("晚风");
    await expectAppError(friendService.addOnlineFriend("MW-9C4N"), "CONFLICT");

    // 未知码：模拟生成一位旅人
    const stranger = await friendService.searchOnlinePlayer("MW-7K3Q");
    expect(stranger.player?.name).toBe("旅人·7K3Q");
    const strangerFriend = await friendService.addOnlineFriend("MW-7K3Q");
    expect(strangerFriend.friendCode).toBe("MW-7K3Q");
    expect(strangerFriend.custom).toBe(true);

    // 格式错误
    await expectAppError(friendService.searchOnlinePlayer(""), "VALIDATION_ERROR");
    await expectAppError(friendService.searchOnlinePlayer("abc"), "VALIDATION_ERROR");
    await expectAppError(friendService.searchOnlinePlayer("MW-0000"), "VALIDATION_ERROR");

    // 删除好友后好友码可再次添加
    await friendService.deleteFriend(added.id);
    expect((await friendService.searchOnlinePlayer("MW-9C4N")).alreadyFriend).toBe(false);
  });

  it("删除自定义好友：好友与留言一起删除，不影响其他好友、收藏品和房间摆放", async () => {
    // 先把友谊纪念品收下并摆进房间，确认删除好友不会影响它
    await friendService.claimGift("msg_lin_2");
    const owned = await collectionService.getUserCollectibles();
    const envelope = owned.find((o) => o.templateId === "c_envelope")!;
    await roomService.placeItem({ slotId: "desk_1", collectibleId: envelope.id });

    const created = await friendService.createFriend({
      name: "小灰",
      avatarEmoji: "🐰",
      avatarColor: "#C58BA6",
      statusText: "在晒太阳",
      bio: "",
      interests: [],
    });
    await friendService.postMessage(created.id, "晚上一起看星星吧");
    expect(await friendService.getMessages(created.id)).toHaveLength(2);

    await friendService.deleteFriend(created.id);
    expect(await friendService.getFriend(created.id)).toBeNull();
    expect(await friendService.getMessages(created.id)).toEqual([]);
    // 其他好友及其留言不受影响
    expect((await friendService.getFriends()).map((f) => f.id).sort()).toEqual([
      "friend_lin",
      "friend_mumu",
      "friend_zhou",
    ]);
    expect((await friendService.getMessages("friend_lin")).some((m) => m.id === "msg_lin_2")).toBe(true);
    // 收藏品仍在图鉴与房间里
    expect((await collectionService.getUserCollectibles()).some((o) => o.id === envelope.id)).toBe(true);
    expect(await roomService.getRoomItems()).toHaveLength(1);

    await expectAppError(friendService.deleteFriend(created.id), "NOT_FOUND");
    await expectAppError(friendService.deleteFriend("friend_missing"), "NOT_FOUND");
  });
});

describe("profileService：个人档案、头像与统计", () => {
  it("读取与保存档案：去空白、校验昵称与兴趣数量", async () => {
    const initial = await profileService.getProfile();
    expect(initial.nickname).toBeTruthy();

    const saved = await profileService.updateProfile({
      nickname: "  小森  ",
      bio: "  在练习好好生活  ",
      interests: [" 阅读 ", "散步", "  ", "陶艺"],
    });
    expect(saved.nickname).toBe("小森");
    expect(saved.bio).toBe("在练习好好生活");
    expect(saved.interests).toEqual(["阅读", "散步", "陶艺"]);
    expect((await profileService.getProfile()).interests).toEqual(["阅读", "散步", "陶艺"]);

    await expectAppError(profileService.updateProfile({ nickname: "  ", bio: "", interests: [] }), "VALIDATION_ERROR");
    await expectAppError(
      profileService.updateProfile({ nickname: "ok", bio: "", interests: Array.from({ length: 13 }, (_, i) => `i${i}`) }),
      "VALIDATION_ERROR",
    );
  });

  it("头像上传、替换与移除会清理旧图片文件，且不影响已保存的档案字段", async () => {
    await profileService.updateProfile({ nickname: "阿禾", bio: "慢慢走", interests: ["散步"] });

    const withAvatar = await profileService.uploadAvatar(pngFile("a.png"));
    const firstFileId = withAvatar.avatarFileId!;
    expect(firstFileId).toBeTruthy();
    await expectAppError(profileService.uploadAvatar(new File(["x"], "x.txt", { type: "text/plain" })), "UNSUPPORTED_FILE_TYPE");
    expect((await profileService.getProfile()).avatarFileId).toBe(firstFileId);

    const replaced = await profileService.uploadAvatar(pngFile("b.png"));
    const secondFileId = replaced.avatarFileId!;
    expect(secondFileId).not.toBe(firstFileId);
    expect(await getDb().files.get(firstFileId)).toBeUndefined();
    expect(await getDb().files.get(secondFileId)).toBeDefined();
    expect(replaced.nickname).toBe("阿禾");

    const removed = await profileService.removeAvatar();
    expect(removed.avatarFileId).toBeUndefined();
    expect(await getDb().files.get(secondFileId)).toBeUndefined();
    expect(removed.nickname).toBe("阿禾");
    expect(removed.interests).toEqual(["散步"]);
  });

  it("生活统计与年度回顾：按年份汇总瞬间、标签、心情与归档项目", async () => {
    const tasks = [];
    for (let i = 0; i < 2; i += 1) {
      const task = await taskService.createTask({ title: `统计任务 ${i}`, category: "life", dueDate: todayKey() });
      await taskService.completeTask(task.id);
      tasks.push(task);
    }
    await taskService.createTask({ title: "未完成任务", category: "life", dueDate: todayKey() });

    // 一个完整年份的三条瞬间（带标签与心情），以及今年的一个瞬间
    const currentYear = new Date().getFullYear();
    const pastYear = currentYear - 1;
    await momentService.createMoment({
      content: "三月的第一场电影",
      createdAt: `${pastYear}-03-10T10:00:00.000Z`,
      mood: "happy",
      tagNames: ["电影", "散步"],
    });
    await momentService.createMoment({
      content: "三月散步",
      createdAt: `${pastYear}-03-21T10:00:00.000Z`,
      mood: "calm",
      tagNames: ["散步"],
    });
    await momentService.createMoment({
      content: "七月电影夜",
      createdAt: `${pastYear}-07-05T10:00:00.000Z`,
      mood: "happy",
      tagNames: ["电影"],
    });
    await momentService.createMoment({ content: "今年的记录", mood: "calm" });

    const extra = await projectService.createProject({ title: "年度项目" });
    await projectService.archiveProject(extra.id);

    const stats = await profileService.getStats();
    expect(stats).toMatchObject({
      tasksCompleted: 2,
      moments: 4,
      projectsTotal: 2, // 示例项目 + 新建项目
      projectsActive: 1,
      projectsPaused: 0,
      projectsArchived: 1,
      nodesExplored: 0,
      templatesTotal: 41,
    });
    // 4 条瞬间触发电影票根/手绘地图/旧相机，归档项目触发落成纪念碑
    const ownedIds = (await collectionService.getUserCollectibles()).map((o) => o.templateId).sort();
    expect(ownedIds).toEqual(["c_camera", "c_map", "c_monument", "c_ticket"]);
    expect(stats.collectiblesOwned).toBe(4);

    const review = await profileService.getYearReview(pastYear);
    expect(review.year).toBe(pastYear);
    expect(review.moments).toBe(3);
    expect(review.months).toHaveLength(12);
    expect(review.months[2]).toBe(2); // 3 月
    expect(review.months[6]).toBe(1); // 7 月
    expect(review.months[0]).toBe(0);
    expect(review.topTags[0].count).toBe(2);
    expect(review.topTags).toEqual(
      expect.arrayContaining([
        { name: "电影", count: 2 },
        { name: "散步", count: 2 },
      ]),
    );
    expect(review.moodCounts).toContainEqual({ mood: "happy", count: 2 });
    expect(review.moodCounts).toContainEqual({ mood: "calm", count: 1 });
    expect(review.tasksCompleted).toBe(0);
    expect(review.collectiblesObtained).toBe(0);
    expect(review.archivedProjects).toBe(0);

    const currentReview = await profileService.getYearReview(currentYear);
    expect(currentReview.moments).toBe(1);
    expect(currentReview.tasksCompleted).toBe(2);
    expect(currentReview.archivedProjects).toBe(1);
    expect(currentReview.collectiblesObtained).toBeGreaterThanOrEqual(1);
  });
});
