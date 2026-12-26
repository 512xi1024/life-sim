import { addDays } from "date-fns";
import { describe, expect, it, vi } from "vitest";
import { toDateKey, todayKey } from "../domain/date";
import { collectionService } from "../services/collectionService";
import { focusService } from "../services/focusService";
import { taskService } from "../services/taskService";
import { furnitureService } from "../services/furnitureService";
import { unlockService } from "../services/unlockService";
import { expectAppError } from "../test/helpers";

// 隔离家具轨道：本文件专注测试解锁门控，家具掉落在 furnitureService.test.ts 单独覆盖。
vi.spyOn(furnitureService, "rollDrop").mockResolvedValue(null);

function offsetDate(baseKey: string, days: number): string {
  return toDateKey(addDays(new Date(`${baseKey}T00:00:00`), days));
}

describe("taskService：日常任务", () => {
  it("完成任务会写历史，撤销完成不删除旧记录，重复操作保持幂等", async () => {
    const task = await taskService.createTask({
      title: "读 20 页书",
      category: "study",
      dueDate: todayKey(),
    });
    expect(task.status).toBe("pending");

    await taskService.completeTask(task.id);
    await taskService.completeTask(task.id); // 重复完成不应追加日志
    let logs = await taskService.getTaskLogs(task.id);
    expect(logs).toHaveLength(1);
    expect(logs[0].action).toBe("completed");
    expect((await taskService.getTask(task.id))?.status).toBe("completed");

    await taskService.reopenTask(task.id);
    await taskService.reopenTask(task.id); // 重复撤销不应追加日志
    logs = await taskService.getTaskLogs(task.id);
    expect(logs).toHaveLength(2);
    expect(logs.map((l) => l.action).sort()).toEqual(["completed", "reopened"]);
    expect((await taskService.getTask(task.id))?.status).toBe("pending");

    await taskService.completeTask(task.id);
    logs = await taskService.getTaskLogs(task.id);
    expect(logs).toHaveLength(3);
    expect(logs.filter((l) => l.action === "completed")).toHaveLength(2);

    // 再次撤销后历史仍完整保留
    await taskService.reopenTask(task.id);
    logs = await taskService.getTaskLogs(task.id);
    expect(logs).toHaveLength(4);
  });

  it("创建、编辑、删除普通任务：删除时一并清理完成历史", async () => {
    const task = await taskService.createTask({
      title: "散步 20 分钟",
      description: "不带耳机",
      category: "health",
      dueDate: todayKey(),
    });

    const updated = await taskService.updateTask(task.id, {
      title: "散步 30 分钟",
      description: "",
      category: "health",
      dueDate: todayKey(),
    });
    expect(updated.title).toBe("散步 30 分钟");
    expect(updated.description).toBeUndefined();

    await taskService.completeTask(task.id);
    expect(await taskService.getTaskLogs(task.id)).toHaveLength(1);

    await taskService.deleteTask(task.id);
    expect(await taskService.getTask(task.id)).toBeNull();
    expect(await taskService.getTaskLogs(task.id)).toHaveLength(0);
  });

  it("无日期（随时）任务也能按分类与关键词正常创建和筛选", async () => {
    const task = await taskService.createTask({
      title: "整理书架",
      category: "life",
      dueDate: undefined,
    });
    expect(task.dueDate).toBeUndefined();
    const todays = await taskService.getTasks(todayKey());
    expect(todays.some((t) => t.id === task.id)).toBe(false);
    const all = await taskService.getTasks();
    expect(all.some((t) => t.id === task.id)).toBe(true);
  });

  it("输入校验：空标题、非法重复规则、结束日期早于开始日期都会明确报错", async () => {
    await expectAppError(
      taskService.createTask({ title: "   ", category: "life" }),
      "VALIDATION_ERROR",
    );
    await expectAppError(
      taskService.createTask({
        title: "每周复盘",
        category: "work",
        repeat: { frequency: "weekly", interval: 1, weekdays: [] },
      }),
      "VALIDATION_ERROR",
    );
    await expectAppError(
      taskService.createTask({
        title: "每天喝水",
        category: "health",
        dueDate: todayKey(),
        repeat: { frequency: "daily", interval: 1, endDate: offsetDate(todayKey(), -1) },
      }),
      "VALIDATION_ERROR",
    );
    await expectAppError(taskService.completeTask("task_missing"), "NOT_FOUND");
  });

  it("重复任务：按规则生成实例、删除某一天不会再次生成、不同日期互不影响", async () => {
    const today = todayKey();
    const start = new Date(`${today}T00:00:00`);
    const startWeekday = start.getDay();
    const nextWeekday = (startWeekday + 1) % 7;
    const templateStartTask = await taskService.createTask({
      title: "晨间拉伸",
      category: "health",
      dueDate: today,
      repeat: { frequency: "weekly", interval: 1, weekdays: [startWeekday, nextWeekday] },
    });
    expect(templateStartTask.templateId).toBeTruthy();

    const tomorrow = offsetDate(today, 1);
    const afterTomorrow = offsetDate(today, 2);
    const tomorrowTasks = (await taskService.getTasks(tomorrow)).filter(
      (t) => t.templateId === templateStartTask.templateId,
    );
    expect(tomorrowTasks).toHaveLength(1);
    expect(tomorrowTasks[0].id).not.toBe(templateStartTask.id);
    expect(tomorrowTasks[0].status).toBe("pending");

    // 重复调用不会重复生成
    const again = (await taskService.getTasks(tomorrow)).filter(
      (t) => t.templateId === templateStartTask.templateId,
    );
    expect(again).toHaveLength(1);

    // 不在重复规则里的日期没有实例
    const offDay = (await taskService.getTasks(afterTomorrow)).filter(
      (t) => t.templateId === templateStartTask.templateId,
    );
    expect(offDay).toHaveLength(0);

    // 删除明天的实例（tombstone），再次查询也不会重新生成
    const tomorrowTaskId = tomorrowTasks[0].id;
    await taskService.deleteTask(tomorrowTaskId);
    expect(await taskService.getTask(tomorrowTaskId)).toBeNull();
    const afterDelete = (await taskService.getTasks(tomorrow)).filter(
      (t) => t.templateId === templateStartTask.templateId,
    );
    expect(afterDelete).toHaveLength(0);

    // 今天开始的实例与模板不受影响
    const todayTasks = (await taskService.getTasks(today)).filter(
      (t) => t.templateId === templateStartTask.templateId,
    );
    expect(todayTasks.map((t) => t.id)).toContain(templateStartTask.id);
    const template = await taskService.getTemplate(templateStartTask.templateId!);
    expect(template).not.toBeNull();
  });

  it("编辑重复模板：同步未来未完成实例，已完成的实例保持不变，不符合新规则的未来实例被移除", async () => {
    const today = todayKey();
    const created = await taskService.createTask({
      title: "每日阅读（旧）",
      description: "旧描述",
      category: "study",
      dueDate: today,
      repeat: { frequency: "daily", interval: 1, endDate: offsetDate(today, 5) },
    });
    const templateId = created.templateId!;

    // 先生成明天的实例
    await taskService.getTasks(offsetDate(today, 1));

    // 完成今天这一天的实例
    await taskService.completeTask(created.id);

    // 规则改成每 2 天，并修改标题；结束日期仍是 today + 4
    const updatedTemplate = await taskService.updateTemplate(templateId, {
      title: "每日阅读（新）",
      description: "新描述",
      category: "study",
      repeat: { frequency: "daily", interval: 2, endDate: offsetDate(today, 4) },
    });
    expect(updatedTemplate.title).toBe("每日阅读（新）");

    const all = (await taskService.getTasks()).filter((t) => t.templateId === templateId);
    const byDate = new Map(all.map((t) => [t.dueDate, t]));
    expect(Array.from(byDate.keys()).sort()).toEqual([
      today,
      offsetDate(today, 2),
      offsetDate(today, 4),
    ]);

    const completedToday = byDate.get(today)!;
    expect(completedToday.status).toBe("completed");
    expect(completedToday.title).toBe("每日阅读（旧）"); // 历史实例不变

    for (const date of [offsetDate(today, 2), offsetDate(today, 4)]) {
      const task = byDate.get(date)!;
      expect(task.status).toBe("pending");
      expect(task.title).toBe("每日阅读（新）");
      expect(task.description).toBe("新描述");
    }

    // 被移除的未来实例（明天）不再出现，也不会重新生成
    const tomorrow = (await taskService.getTasks(offsetDate(today, 1))).filter(
      (t) => t.templateId === templateId,
    );
    expect(tomorrow).toHaveLength(0);

    // 超出结束日期的日期不会再生成
    const beyond = (await taskService.getTasks(offsetDate(today, 6))).filter(
      (t) => t.templateId === templateId,
    );
    expect(beyond).toHaveLength(0);
  });

  it("删除重复模板：未完成实例移除，已完成实例保留为普通任务", async () => {
    const today = todayKey();
    const created = await taskService.createTask({
      title: "整理桌面",
      category: "life",
      dueDate: today,
      repeat: { frequency: "daily", interval: 1 },
    });
    const templateId = created.templateId!;
    const tomorrowTasks = (await taskService.getTasks(offsetDate(today, 1))).filter(
      (t) => t.templateId === templateId,
    );
    expect(tomorrowTasks).toHaveLength(1);

    await taskService.completeTask(created.id);
    await taskService.deleteTemplate(templateId);

    expect(await taskService.getTemplate(templateId)).toBeNull();
    const kept = await taskService.getTask(created.id);
    expect(kept).not.toBeNull();
    expect(kept?.status).toBe("completed");
    expect(kept?.templateId).toBeUndefined();
    expect(await taskService.getTask(tomorrowTasks[0].id)).toBeNull();
    const logs = await taskService.getTaskLogs(created.id);
    expect(logs.filter((l) => l.action === "completed")).toHaveLength(1);
  });
});

describe("解锁事件与任务", () => {
  it("番茄钟专注完成第三次才解锁收藏品；直接划掉不解锁；重开标记待验证、重新专注恢复", async () => {
    const received: string[] = [];
    const unsubscribe = unlockService.subscribe((result) => {
      received.push(result.template.id);
    });

    const targetRule = await unlockService.getRuleProgress("rule_first_steps");
    expect(targetRule).toEqual({ progress: 0, target: 3 });

    const tasks = [];
    for (let i = 0; i < 3; i += 1) {
      tasks.push(
        await taskService.createTask({
          title: `第 ${i + 1} 件小事`,
          category: "life",
          dueDate: todayKey(),
        }),
      );
    }

    // 修改1 核心：直接划掉任务不再产生任何收藏品，也刷不动规则进度
    await taskService.completeTask(tasks[0].id);
    await taskService.completeTask(tasks[1].id);
    await taskService.completeTask(tasks[2].id);
    expect(await collectionService.getUserCollectibles()).toHaveLength(0);
    expect(await unlockService.getRuleProgress("rule_first_steps")).toEqual({ progress: 0, target: 3 });

    const focus = (taskId: string) =>
      focusService.recordCompletedFocus({
        taskId,
        startedAt: "2026-12-26T01:00:00.000Z",
        endedAt: "2026-12-26T01:25:00.000Z",
        durationMs: 25 * 60 * 1000,
      });

    // 番茄钟专注（倒计时真实完成）才是唯一解锁途径
    await focus(tasks[0].id);
    await focus(tasks[1].id);
    expect(await collectionService.getUserCollectibles()).toHaveLength(0);
    expect(await unlockService.getRuleProgress("rule_first_steps")).toEqual({ progress: 2, target: 3 });

    await focus(tasks[2].id);
    let owned = await collectionService.getUserCollectibles();
    expect(owned.map((o) => o.templateId)).toEqual(["c_mug"]);
    expect(owned[0].sourceType).toBe("task");
    expect(owned[0].sourceId).toBe(tasks[2].id);
    expect(owned[0].ruleId).toBe("rule_first_steps");
    expect(received).toEqual(["c_mug"]);
    expect(await unlockService.getRuleProgress("rule_first_steps")).toEqual({ progress: 3, target: 3 });

    // 重开 → 待验证；重新专注 → 恢复已验证；不会产生第二条解锁
    await taskService.reopenTask(tasks[2].id);
    owned = await collectionService.getUserCollectibles();
    expect(owned).toHaveLength(1);
    expect(owned[0].status).toBe("pending");

    await focus(tasks[2].id);
    owned = await collectionService.getUserCollectibles();
    expect(owned).toHaveLength(1);
    expect(owned[0].status).toBe("earned");
    expect(received).toEqual(["c_mug"]); // 重新专注不再产生新的解锁通知
    unsubscribe();
  });

  it("按关键词与分类的专项规则通过番茄钟专注解锁对应收藏品", async () => {
    for (let i = 0; i < 3; i += 1) {
      const task = await taskService.createTask({
        title: `阅读《小王子》第 ${i + 1} 章`,
        category: "study",
        dueDate: todayKey(),
      });
      await focusService.recordCompletedFocus({
        taskId: task.id,
        startedAt: "2026-12-26T02:00:00.000Z",
        endedAt: "2026-12-26T02:25:00.000Z",
        durationMs: 25 * 60 * 1000,
      });
    }
    const owned = await collectionService.getUserCollectibles();
    const ids = owned.map((o) => o.templateId).sort();
    // 3 次专注会话 → rule_first_steps（任意任务 3 次）解锁晨间马克杯；
    // 关键词「阅读」3 次 → 阅读台灯；学习分类 3 次 → 观星望远镜
    expect(ids).toContain("c_mug");
    expect(ids).toContain("c_lamp");
    expect(ids).toContain("c_telescope");
    const lamp = owned.find((o) => o.templateId === "c_lamp")!;
    expect(lamp.ruleId).toBe("rule_reading");
  });
});
