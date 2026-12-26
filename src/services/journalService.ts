import { addDays, format } from "date-fns";
import { toDateKey, todayKey } from "../domain/date";
import { AppError } from "../domain/errors";
import { getDb } from "../infra/db";
import { momentRepo } from "../infra/repositories/momentRepo";
import { projectRepo } from "../infra/repositories/projectRepo";
import { taskRepo } from "../infra/repositories/taskRepo";
import type { ISODate } from "../types";

export type JournalEntryKind = "task" | "moment" | "collection" | "project" | "idle";

export interface JournalEntry {
  id: string;
  kind: JournalEntryKind;
  /** HH:mm（idle 条目为空串） */
  time: string;
  text: string;
}

export interface JournalDay {
  date: ISODate;
  /** 如「12月25日」 */
  label: string;
  entries: JournalEntry[];
}

/** 安静日的填充文案，按日期哈希稳定选取 */
const IDLE_LINES = [
  "今天什么也没发生，把窗边的阳光收进了罐子里。",
  "安静的日子也是日子，在笔记本上画了一只打哈欠的猫。",
  "没有任务的日子，给展示柜擦了一遍灰，心情不错。",
  "今天给自己放了个小假，据说恢复效率的效果很好。",
  "翻了翻旧照片，发现原来笑了这么多次。",
];

function localDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return format(d, "yyyy-MM-dd");
}

function timeOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "HH:mm");
}

function formatLabel(date: string): string {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return format(d, "M月d日");
}

function hashCode(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return h;
}

/**
 * 游戏内角色「团子」的生活日志：
 * 按天聚合任务完成、生活点滴、收藏品入库与项目探索/归档，
 * 没有记录的日子给一条安静的填充文案。日期倒序（今天在前）。
 */
export const journalService = {
  async getJournal(dayCount = 7): Promise<JournalDay[]> {
    try {
      const [logs, tasks, moments, collectibles, templates, nodes, projects] = await Promise.all([
        taskRepo.listLogs(),
        taskRepo.listTasks(),
        momentRepo.listMoments(),
        getDb().userCollectibles.toArray(),
        getDb().collectibleTemplates.toArray(),
        projectRepo.listNodes(),
        projectRepo.listProjects(),
      ]);
      const taskById = new Map(tasks.map((t) => [t.id, t]));
      const templateById = new Map(templates.map((t) => [t.id, t]));
      const projectById = new Map(projects.map((p) => [p.id, p]));

      const byDate = new Map<string, JournalEntry[]>();
      const push = (date: string, entry: JournalEntry): void => {
        const list = byDate.get(date);
        if (list) list.push(entry);
        else byDate.set(date, [entry]);
      };

      for (const log of logs) {
        if (log.action !== "completed") continue;
        const task = taskById.get(log.taskId);
        push(localDateKey(log.createdAt), {
          id: `journal-task-${log.id}`,
          kind: "task",
          time: timeOf(log.createdAt),
          text: task ? `完成了任务「${task.title}」` : "完成了一个任务",
        });
      }
      for (const moment of moments) {
        const title = moment.title || moment.content?.slice(0, 18) || "一段心情";
        push(localDateKey(moment.createdAt), {
          id: `journal-moment-${moment.id}`,
          kind: "moment",
          time: timeOf(moment.createdAt),
          text: `记下了「${title}」${moment.mood ? `，心情是${moment.mood}` : ""}`,
        });
      }
      for (const item of collectibles) {
        const template = templateById.get(item.templateId);
        push(localDateKey(item.obtainedAt), {
          id: `journal-collect-${item.id}`,
          kind: "collection",
          time: timeOf(item.obtainedAt),
          text: template ? `把「${template.name}」放进了展示柜` : "得到了一件新的收藏品",
        });
      }
      for (const node of nodes) {
        if (node.status !== "explored") continue;
        const project = projectById.get(node.projectId);
        push(localDateKey(node.updatedAt), {
          id: `journal-node-${node.id}`,
          kind: "project",
          time: timeOf(node.updatedAt),
          text: project
            ? `在项目「${project.title}」里探索了「${node.title}」`
            : `探索了节点「${node.title}」`,
        });
      }
      for (const project of projects) {
        if (project.status !== "archived") continue;
        push(localDateKey(project.updatedAt), {
          id: `journal-archived-${project.id}`,
          kind: "project",
          time: timeOf(project.updatedAt),
          text: `把项目「${project.title}」归档收进了柜子`,
        });
      }

      const today = todayKey();
      const days: JournalDay[] = [];
      for (let i = 0; i < dayCount; i++) {
        const date = toDateKey(addDays(new Date(`${today}T00:00:00`), -i));
        const entries = (byDate.get(date) ?? []).sort((a, b) =>
          a.time.localeCompare(b.time),
        );
        if (entries.length === 0) {
          const lineIndex = Math.abs(hashCode(date)) % IDLE_LINES.length;
          entries.push({
            id: `journal-idle-${date}`,
            kind: "idle",
            time: "",
            text: IDLE_LINES[lineIndex],
          });
        }
        days.push({ date, label: formatLabel(date), entries });
      }
      return days;
    } catch (error) {
      throw new AppError("STORAGE_ERROR", "读取日志失败", error);
    }
  },
};