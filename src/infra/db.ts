import Dexie, { type EntityTable } from "dexie";
import type {
  CollectibleTemplate,
  FocusSession,
  Friend,
  Message,
  Moment,
  MomentImage,
  MomentProject,
  MomentTag,
  Note,
  Project,
  ProjectNode,
  ProjectNodeLink,
  RoomItem,
  SettingEntry,
  StoredFile,
  Tag,
  Task,
  TaskLog,
  TaskOccurrence,
  TaskTemplate,
  UnlockRule,
  UserCollectible,
} from "../types";
import { DB_VERSION } from "../types";

/**
 * IndexedDB（Dexie）数据库定义。
 * 版本升级规则：只追加 db.version(n+1).stores(...).upgrade(...)，禁止删除重建已有数据库。
 * v2：新增 notes 表（笔记本），tasks/taskTemplates 增加 rewardSetId 索引（奖励套装）。
 */
export class LifeSimDB extends Dexie {
  tasks!: EntityTable<Task, "id">;
  taskLogs!: EntityTable<TaskLog, "id">;
  taskTemplates!: EntityTable<TaskTemplate, "id">;
  taskOccurrences!: EntityTable<TaskOccurrence, "id">;
  projects!: EntityTable<Project, "id">;
  projectNodes!: EntityTable<ProjectNode, "id">;
  projectNodeLinks!: EntityTable<ProjectNodeLink, "id">;
  moments!: EntityTable<Moment, "id">;
  momentImages!: EntityTable<MomentImage, "id">;
  files!: EntityTable<StoredFile, "id">;
  tags!: EntityTable<Tag, "id">;
  momentTags!: EntityTable<MomentTag, "momentId">;
  momentProjects!: EntityTable<MomentProject, "momentId">;
  collectibleTemplates!: EntityTable<CollectibleTemplate, "id">;
  userCollectibles!: EntityTable<UserCollectible, "id">;
  unlockRules!: EntityTable<UnlockRule, "id">;
  roomItems!: EntityTable<RoomItem, "id">;
  settings!: EntityTable<SettingEntry, "key">;
  friends!: EntityTable<Friend, "id">;
  messages!: EntityTable<Message, "id">;
  notes!: EntityTable<Note, "id">;
  focusSessions!: EntityTable<FocusSession, "id">;

  constructor(name = "life-sim") {
    super(name);
    this.version(2).stores({
      tasks: "id, dueDate, status, projectId, templateId, category, rewardSetId",
      taskLogs: "id, taskId, createdAt",
      taskTemplates: "id",
      taskOccurrences: "id, &[templateId+date], templateId, taskId, date",
      projects: "id, status, createdAt",
      projectNodes: "id, projectId, status",
      projectNodeLinks: "id, sourceNodeId, targetNodeId",
      moments: "id, createdAt",
      momentImages: "id, momentId, fileId, sortOrder",
      files: "id, createdAt",
      tags: "id, &name",
      momentTags: "[momentId+tagId], momentId, tagId",
      momentProjects: "[momentId+projectId], momentId, projectId",
      collectibleTemplates: "id, category",
      userCollectibles: "id, &templateId, ruleId, sourceId, obtainedAt",
      unlockRules: "id, collectibleTemplateId, type",
      roomItems: "id, &slotId, &collectibleId",
      settings: "key",
      friends: "id",
      messages: "id, friendId, createdAt",
      notes: "id, createdAt",
    });
    // v3（修改1）：新增 focusSessions 表——真实走完倒计时的番茄钟专注会话。
    // 任务系收藏品的解锁与掉落只认这张表里的完成记录，直接划掉任务不再产生任何奖励。
    this.version(DB_VERSION).stores({
      focusSessions: "id, taskId, endedAt",
    });
  }
}

/** 业务数据表清单（备份/恢复/清空时统一使用） */
export const BUSINESS_TABLES = [
  "tasks",
  "taskLogs",
  "taskTemplates",
  "taskOccurrences",
  "projects",
  "projectNodes",
  "projectNodeLinks",
  "moments",
  "momentImages",
  "files",
  "tags",
  "momentTags",
  "momentProjects",
  "collectibleTemplates",
  "userCollectibles",
  "unlockRules",
  "roomItems",
  "settings",
  "friends",
  "messages",
  "notes",
  "focusSessions",
] as const;

export type BusinessTableName = (typeof BUSINESS_TABLES)[number];

export const db = new LifeSimDB();

/** 允许测试注入独立数据库实例 */
let activeDb: LifeSimDB = db;

export function getDb(): LifeSimDB {
  return activeDb;
}

export function setActiveDb(next: LifeSimDB): void {
  activeDb = next;
}

export function resetActiveDb(): void {
  activeDb = db;
}