import { addDays } from "date-fns";
import { expandRepeatDates, repeatMatchesDate, toDateKey, todayKey } from "../domain/date";
import { AppError } from "../domain/errors";
import { createId, nowIso } from "../domain/id";
import {
  createTaskSchema,
  parseWithSchema,
  updateTaskSchema,
  updateTaskTemplateSchema,
} from "../domain/schemas";
import { getDb } from "../infra/db";
import { taskRepo } from "../infra/repositories/taskRepo";
import type {
  ISODate,
  RepeatRule,
  Task,
  TaskLog,
  TaskTemplate,
} from "../types";
import { collectionService } from "./collectionService";

export interface CreateTaskInput {
  title: string;
  description?: string;
  category: Task["category"];
  dueDate?: string;
  projectId?: string;
  /** 完成后发放的奖励套装 id（系统内置套装，见 domain/rewardSets） */
  rewardSetId?: string;
  repeat?: RepeatRule;
}

export type UpdateTaskInput = Omit<CreateTaskInput, "repeat">;

export type UpdateTaskTemplateInput = UpdateTaskInput & { repeat: RepeatRule };

const HORIZON_DAYS = 60;

function horizonEnd(from: ISODate): ISODate {
  return toDateKey(addDays(new Date(`${from}T00:00:00`), HORIZON_DAYS));
}

function cleanOptional(value: string | undefined): string | undefined {
  return value && value.length > 0 ? value : undefined;
}

async function ensureOccurrences(rangeStart: ISODate, rangeEnd: ISODate): Promise<void> {
  const database = getDb();
  await database.transaction(
    "rw",
    [database.tasks, database.taskTemplates, database.taskOccurrences],
    async () => {
      const templates = await database.taskTemplates.toArray();
      for (const template of templates) {
        const dates = expandRepeatDates(template.repeat, template.startDate, rangeStart, rangeEnd);
        for (const date of dates) {
          const existing = await taskRepo.getOccurrence(template.id, date);
          if (existing) continue; // 已生成，或被用户主动删除（taskId 为空）
          const now = nowIso();
          const task: Task = {
            id: createId("task"),
            title: template.title,
            description: template.description,
            category: template.category,
            dueDate: date,
            projectId: template.projectId,
            templateId: template.id,
            rewardSetId: template.rewardSetId,
            status: "pending",
            createdAt: now,
            updatedAt: now,
          };
          await taskRepo.addTask(task);
          await taskRepo.addOccurrence({
            id: createId("occ"),
            templateId: template.id,
            date,
            taskId: task.id,
          });
        }
      }
    },
  );
}

function validateRepeatDates(repeat: RepeatRule, startDate: ISODate): void {
  if (repeat.endDate && repeat.endDate < startDate) {
    throw new AppError("VALIDATION_ERROR", "重复结束日期不能早于开始日期");
  }
}

export const taskService = {
  /** 不传日期返回全部任务；传入日期会先按重复规则补齐当天实例 */
  async getTasks(date?: string): Promise<Task[]> {
    try {
      if (date) {
        await ensureOccurrences(date, date);
        const tasks = await taskRepo.listTasksByDate(date);
        return tasks.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      }
      return await taskRepo.listTasks();
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("STORAGE_ERROR", "读取任务失败", error);
    }
  },

  async getTask(id: string): Promise<Task | null> {
    const task = await taskRepo.getTask(id);
    return task ?? null;
  },

  async createTask(data: CreateTaskInput): Promise<Task> {
    const input = parseWithSchema(createTaskSchema, data);
    const database = getDb();
    const now = nowIso();

    if (!input.repeat) {
      const task: Task = {
        id: createId("task"),
        title: input.title,
        description: input.description,
        category: input.category,
        dueDate: input.dueDate,
        projectId: cleanOptional(input.projectId),
        rewardSetId: cleanOptional(input.rewardSetId),
        status: "pending",
        createdAt: now,
        updatedAt: now,
      };
      try {
        await taskRepo.addTask(task);
      } catch (error) {
        throw new AppError("STORAGE_ERROR", "保存任务失败", error);
      }
      return task;
    }

    const startDate = input.dueDate ?? todayKey();
    const repeat: RepeatRule = { ...input.repeat, endDate: input.repeat.endDate || undefined };
    validateRepeatDates(repeat, startDate);

    const template: TaskTemplate = {
      id: createId("tpl"),
      title: input.title,
      description: input.description,
      category: input.category,
      projectId: cleanOptional(input.projectId),
      rewardSetId: cleanOptional(input.rewardSetId),
      repeat,
      startDate,
      createdAt: now,
      updatedAt: now,
    };
    const task: Task = {
      id: createId("task"),
      title: template.title,
      description: template.description,
      category: template.category,
      dueDate: startDate,
      projectId: template.projectId,
      templateId: template.id,
      rewardSetId: template.rewardSetId,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };
    try {
      await database.transaction(
        "rw",
        [database.taskTemplates, database.tasks, database.taskOccurrences],
        async () => {
          await taskRepo.addTemplate(template);
          await taskRepo.addTask(task);
          await taskRepo.addOccurrence({
            id: createId("occ"),
            templateId: template.id,
            date: startDate,
            taskId: task.id,
          });
        },
      );
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "保存重复任务失败", error);
    }
    return task;
  },

  /** 编辑任务实例：只影响当前实例，不改变重复模板与历史记录 */
  async updateTask(id: string, data: UpdateTaskInput): Promise<Task> {
    const patch = parseWithSchema(updateTaskSchema, data);
    const existing = await taskRepo.getTask(id);
    if (!existing) throw new AppError("NOT_FOUND", "任务不存在或已被删除");
    const updated: Task = {
      ...existing,
      title: patch.title,
      description: patch.description,
      category: patch.category,
      dueDate: patch.dueDate,
      projectId: cleanOptional(patch.projectId),
      rewardSetId: cleanOptional(patch.rewardSetId),
      updatedAt: nowIso(),
    };
    try {
      await taskRepo.putTask(updated);
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "更新任务失败", error);
    }
    return updated;
  },

  /**
   * 删除任务。
   * - 普通任务：同时清理其操作记录。
   * - 重复实例：仅移除当天实例，保留占位避免再次自动生成，模板不受影响。
   */
  async deleteTask(id: string): Promise<void> {
    const existing = await taskRepo.getTask(id);
    if (!existing) throw new AppError("NOT_FOUND", "任务不存在或已被删除");
    const database = getDb();
    try {
      await database.transaction(
        "rw",
        [database.tasks, database.taskLogs, database.taskOccurrences],
        async () => {
          if (existing.templateId) {
            const occurrences = await taskRepo.listOccurrences(existing.templateId);
            const occurrence = occurrences.find((o) => o.taskId === id);
            if (occurrence) {
              await taskRepo.putOccurrence({ ...occurrence, taskId: "" });
            }
          }
          await taskRepo.deleteLogsByTask(id);
          await taskRepo.deleteTask(id);
        },
      );
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "删除任务失败", error);
    }
    // 修改1：任务删除后，把其获得的收藏品标记为「待验证」（来源任务已不存在，为终态诚实状态；
    // 不级联删除收藏品、不惩罚）。
    await collectionService.markTaskCollectiblesPending(id);
  },

  /** 完成任务：幂等，重复点击不会产生第二条完成记录 */
  async completeTask(id: string): Promise<void> {
    const database = getDb();
    try {
      await database.transaction("rw", [database.tasks, database.taskLogs], async () => {
        const current = await taskRepo.getTask(id);
        if (!current) throw new AppError("NOT_FOUND", "任务不存在或已被删除");
        if (current.status === "completed") return;
        const now = nowIso();
        await taskRepo.putTask({ ...current, status: "completed", updatedAt: now });
        await taskRepo.addLog({
          id: createId("log"),
          taskId: id,
          action: "completed",
          createdAt: now,
        });
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("STORAGE_ERROR", "完成任务失败", error);
    }
    // 修改1：直接划掉任务不再触发任何奖励（解锁 / 套装掉落 / 衣橱掉落）。
    // 奖励只在番茄钟真实走完倒计时、由 focusService.recordCompletedFocus 时发生。
  },

  /** 撤销完成：幂等，生成 reopened 记录，不删除历史完成记录 */
  async reopenTask(id: string): Promise<void> {
    const database = getDb();
    try {
      await database.transaction("rw", [database.tasks, database.taskLogs], async () => {
        const current = await taskRepo.getTask(id);
        if (!current) throw new AppError("NOT_FOUND", "任务不存在或已被删除");
        if (current.status === "pending") return;
        const now = nowIso();
        await taskRepo.putTask({ ...current, status: "pending", updatedAt: now });
        await taskRepo.addLog({
          id: createId("log"),
          taskId: id,
          action: "reopened",
          createdAt: now,
        });
      });
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "撤销完成失败", error);
    }
    // 修改1：撤销完成后，把该任务获得的收藏品标记为「待验证」（不删除、不惩罚）。
    // 用番茄钟重新专注该任务即可恢复为已验证。
    await collectionService.markTaskCollectiblesPending(id);
  },

  async getTaskLogs(id: string): Promise<TaskLog[]> {
    try {
      return await taskRepo.listLogs(id);
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "读取任务历史失败", error);
    }
  },

  async getTemplates(): Promise<TaskTemplate[]> {
    return taskRepo.listTemplates();
  },

  async getTemplate(id: string): Promise<TaskTemplate | null> {
    return (await taskRepo.getTemplate(id)) ?? null;
  },

  /**
   * 编辑重复模板：更新未来尚未完成的实例；已完成的历史实例保持不变。
   */
  async updateTemplate(id: string, data: UpdateTaskTemplateInput): Promise<TaskTemplate> {
    const patch = parseWithSchema(updateTaskTemplateSchema, data);
    const database = getDb();
    const existing = await taskRepo.getTemplate(id);
    if (!existing) throw new AppError("NOT_FOUND", "重复任务模板不存在");
    const repeat: RepeatRule = { ...patch.repeat, endDate: patch.repeat.endDate || undefined };
    validateRepeatDates(repeat, existing.startDate);
    const updated: TaskTemplate = {
      ...existing,
      title: patch.title,
      description: patch.description,
      category: patch.category,
      projectId: cleanOptional(patch.projectId),
      rewardSetId: cleanOptional(patch.rewardSetId),
      repeat,
      updatedAt: nowIso(),
    };

    await database.transaction(
      "rw",
      [database.taskTemplates, database.tasks, database.taskLogs, database.taskOccurrences],
      async () => {
        await taskRepo.putTemplate(updated);
        const today = todayKey();
        const rangeEnd = horizonEnd(today);
        const validDates = new Set(
          expandRepeatDates(updated.repeat, updated.startDate, today, rangeEnd),
        );
        const occurrences = await taskRepo.listOccurrences(id);
        for (const occ of occurrences) {
          if (occ.date < today) continue;
          if (!occ.taskId) {
            // 用户手动删除过的某一天：若规则仍覆盖则继续保留占位
            if (!validDates.has(occ.date)) await taskRepo.deleteOccurrence(occ.id);
            continue;
          }
          const task = await taskRepo.getTask(occ.taskId);
          if (!task) {
            await taskRepo.deleteOccurrence(occ.id);
            continue;
          }
          if (task.status === "completed") continue; // 历史实例不修改
          if (!validDates.has(occ.date)) {
            await taskRepo.deleteTask(task.id);
            await taskRepo.deleteLogsByTask(task.id);
            await taskRepo.deleteOccurrence(occ.id);
          } else {
            await taskRepo.putTask({
              ...task,
              title: updated.title,
              description: updated.description,
              category: updated.category,
              projectId: updated.projectId,
              rewardSetId: updated.rewardSetId,
              updatedAt: updated.updatedAt,
            });
          }
        }
        for (const date of validDates) {
          const existingOcc = await taskRepo.getOccurrence(id, date);
          if (existingOcc) continue;
          const now = nowIso();
          const task: Task = {
            id: createId("task"),
            title: updated.title,
            description: updated.description,
            category: updated.category,
            dueDate: date,
            projectId: updated.projectId,
            templateId: updated.id,
            rewardSetId: updated.rewardSetId,
            status: "pending",
            createdAt: now,
            updatedAt: now,
          };
          await taskRepo.addTask(task);
          await taskRepo.addOccurrence({
            id: createId("occ"),
            templateId: updated.id,
            date,
            taskId: task.id,
          });
        }
      },
    );
    return updated;
  },

  /**
   * 删除重复模板：未完成实例一并移除；已完成的实例保留为普通历史任务。
   */
  async deleteTemplate(id: string): Promise<void> {
    const database = getDb();
    const template = await taskRepo.getTemplate(id);
    if (!template) throw new AppError("NOT_FOUND", "重复任务模板不存在");
    await database.transaction(
      "rw",
      [database.taskTemplates, database.tasks, database.taskLogs, database.taskOccurrences],
      async () => {
        const tasks = await taskRepo.listTasks();
        const related = tasks.filter((t) => t.templateId === id);
        for (const task of related) {
          if (task.status === "completed") {
            await taskRepo.putTask({ ...task, templateId: undefined, updatedAt: nowIso() });
          } else {
            await taskRepo.deleteLogsByTask(task.id);
            await taskRepo.deleteTask(task.id);
          }
        }
        await taskRepo.deleteOccurrencesByTemplate(id);
        await taskRepo.deleteTemplate(id);
      },
    );
  },

  /** 供界面预览重复规则在某个日期是否命中 */
  matchesRepeat(repeat: RepeatRule, startDate: ISODate, date: ISODate): boolean {
    return repeatMatchesDate(repeat, startDate, date);
  },
};