import { getDb } from "../db";
import type { Task, TaskLog, TaskOccurrence, TaskTemplate } from "../../types";

export const taskRepo = {
  async listTasks(): Promise<Task[]> {
    return getDb().tasks.toArray();
  },
  async listTasksByDate(date: string): Promise<Task[]> {
    return getDb().tasks.where("dueDate").equals(date).toArray();
  },
  async getTask(id: string): Promise<Task | undefined> {
    return getDb().tasks.get(id);
  },
  async addTask(task: Task): Promise<void> {
    await getDb().tasks.add(task);
  },
  async putTask(task: Task): Promise<void> {
    await getDb().tasks.put(task);
  },
  async deleteTask(id: string): Promise<void> {
    await getDb().tasks.delete(id);
  },
  async listLogs(taskId?: string): Promise<TaskLog[]> {
    const logs = taskId
      ? await getDb().taskLogs.where("taskId").equals(taskId).toArray()
      : await getDb().taskLogs.toArray();
    return logs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  async addLog(log: TaskLog): Promise<void> {
    await getDb().taskLogs.add(log);
  },
  async deleteLogsByTask(taskId: string): Promise<void> {
    await getDb().taskLogs.where("taskId").equals(taskId).delete();
  },
  async clearLogsForRemovedTask(taskId: string): Promise<void> {
    // 任务被删除后不保留失去归属的操作记录
    await getDb().taskLogs.where("taskId").equals(taskId).delete();
  },

  async listTemplates(): Promise<TaskTemplate[]> {
    return getDb().taskTemplates.toArray();
  },
  async getTemplate(id: string): Promise<TaskTemplate | undefined> {
    return getDb().taskTemplates.get(id);
  },
  async addTemplate(t: TaskTemplate): Promise<void> {
    await getDb().taskTemplates.add(t);
  },
  async putTemplate(t: TaskTemplate): Promise<void> {
    await getDb().taskTemplates.put(t);
  },
  async deleteTemplate(id: string): Promise<void> {
    await getDb().taskTemplates.delete(id);
  },

  async listOccurrences(templateId?: string): Promise<TaskOccurrence[]> {
    if (templateId) {
      return getDb().taskOccurrences.where("templateId").equals(templateId).toArray();
    }
    return getDb().taskOccurrences.toArray();
  },
  async getOccurrence(templateId: string, date: string): Promise<TaskOccurrence | undefined> {
    return getDb().taskOccurrences.where("[templateId+date]").equals([templateId, date]).first();
  },
  async addOccurrence(o: TaskOccurrence): Promise<void> {
    await getDb().taskOccurrences.add(o);
  },
  async putOccurrence(o: TaskOccurrence): Promise<void> {
    await getDb().taskOccurrences.put(o);
  },
  async deleteOccurrence(id: string): Promise<void> {
    await getDb().taskOccurrences.delete(id);
  },
  async deleteOccurrencesByTemplate(templateId: string): Promise<void> {
    await getDb().taskOccurrences.where("templateId").equals(templateId).delete();
  },
};
