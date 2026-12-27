import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { z } from "zod";
import { APP_VERSION } from "../config";
import { AppError, toAppError } from "../domain/errors";
import { nowIso } from "../domain/id";
import { backupSchema, type BackupManifest } from "../domain/schemas";
import { getSlot } from "../domain/scene";
import { BUSINESS_TABLES, getDb, type BusinessTableName } from "../infra/db";
import { initializeDatabase } from "../infra/seed";
import {
  BACKUP_FORMAT,
  DB_VERSION,
  TASK_CATEGORIES,
} from "../types";

const idRecord = z.object({ id: z.string().min(1) }).passthrough();
const isoString = z.string().min(1);

/** 各表记录的最小结构校验（防止格式正确但内容损坏的备份覆盖数据） */
const RECORD_SCHEMAS: Record<BusinessTableName, z.ZodTypeAny> = {
  tasks: idRecord.extend({
    title: z.string().min(1),
    category: z.enum(TASK_CATEGORIES as [string, ...string[]]),
    status: z.enum(["pending", "completed"]),
    createdAt: isoString,
    updatedAt: isoString,
  }),
  taskLogs: idRecord.extend({
    taskId: z.string(),
    action: z.enum(["completed", "reopened"]),
    createdAt: isoString,
  }),
  taskTemplates: idRecord.extend({
    title: z.string().min(1),
    category: z.enum(TASK_CATEGORIES as [string, ...string[]]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    repeat: z
      .object({
        frequency: z.enum(["daily", "weekly", "monthly"]),
        interval: z.number().int().min(1),
      })
      .passthrough(),
  }),
  taskOccurrences: idRecord.extend({
    templateId: z.string(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    taskId: z.string(),
  }),
  projects: idRecord.extend({
    title: z.string().min(1),
    status: z.enum(["active", "paused", "archived"]),
    createdAt: isoString,
    updatedAt: isoString,
  }),
  projectNodes: idRecord.extend({
    projectId: z.string(),
    title: z.string().min(1),
    type: z.enum(["start", "explore", "experience", "work", "reflection"]),
    status: z.enum(["unexplored", "explored"]),
    positionX: z.number(),
    positionY: z.number(),
  }),
  projectNodeLinks: idRecord.extend({
    sourceNodeId: z.string(),
    targetNodeId: z.string(),
  }),
  moments: idRecord.extend({ createdAt: isoString, updatedAt: isoString }),
  momentImages: idRecord.extend({
    momentId: z.string(),
    fileId: z.string(),
    sortOrder: z.number(),
  }),
  files: idRecord,
  tags: idRecord.extend({ name: z.string().min(1) }),
  momentTags: z.object({ momentId: z.string(), tagId: z.string() }),
  momentProjects: z.object({ momentId: z.string(), projectId: z.string() }),
  collectibleTemplates: idRecord.extend({
    name: z.string().min(1),
    category: z.enum(["daily", "interest", "memory", "friendship", "special", "furniture"]),
    displaySlots: z.array(z.string()),
  }),
  userCollectibles: idRecord.extend({
    templateId: z.string(),
    obtainedAt: isoString,
    sourceType: z.enum(["task", "moment", "project", "manual"]),
    status: z.enum(["earned", "pending"]).optional(),
    focusSessionId: z.string().optional(),
  }),
  unlockRules: idRecord.extend({
    collectibleTemplateId: z.string(),
    type: z.enum([
      "task_completion_count",
      "task_specific_completion_count",
      "moment_count",
      "project_node_count",
      "project_archived",
    ]),
    enabled: z.boolean(),
  }),
  roomItems: idRecord.extend({
    slotId: z.string().min(1),
    collectibleId: z.string().min(1),
    placedAt: isoString,
    updatedAt: isoString,
  }),
  settings: z.object({ key: z.string().min(1), value: z.unknown() }),
  notes: idRecord.extend({
    content: z.string(),
    createdAt: isoString,
    updatedAt: isoString,
  }),
  friends: idRecord.extend({ name: z.string().min(1) }),
  messages: idRecord.extend({
    friendId: z.string(),
    from: z.enum(["me", "friend"]),
    content: z.string(),
    createdAt: isoString,
  }),
  focusSessions: idRecord.extend({
    taskId: z.string(),
    startedAt: isoString,
    endedAt: isoString,
    durationMs: z.number(),
    projectId: z.string().optional(),
    nodeId: z.string().optional(),
    targetTitle: z.string().optional(),
    interrupted: z.boolean().optional(),
  }),
};

export interface BackupSummary {
  appVersion: string;
  dbVersion: number;
  exportedAt: string;
  counts: Record<string, number>;
  fileCount: number;
  totalFileBytes: number;
  warnings: string[];
}

interface ParsedBackup {
  manifest: BackupManifest;
  zip: Record<string, Uint8Array>;
  warnings: string[];
}

async function readBytes(source: Blob | ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  if (source instanceof Uint8Array) return source;
  if (source instanceof ArrayBuffer) return new Uint8Array(source);
  if (source && typeof (source as Blob).arrayBuffer === "function") {
    return new Uint8Array(await source.arrayBuffer());
  }
  throw new AppError("BACKUP_INVALID", "无法读取备份文件");
}

function summarize(manifest: BackupManifest, warnings: string[]): BackupSummary {
  const counts: Record<string, number> = {};
  const data = manifest.data as unknown as Record<string, unknown[]>;
  for (const table of BUSINESS_TABLES) {
    const rows = data[table];
    counts[table] = Array.isArray(rows) ? rows.length : 0;
  }
  return {
    appVersion: manifest.appVersion,
    dbVersion: manifest.dbVersion,
    exportedAt: manifest.exportedAt,
    counts,
    fileCount: manifest.data.files.length,
    totalFileBytes: manifest.data.files.reduce((sum, f) => sum + f.size, 0),
    warnings,
  };
}

function dataOf(manifest: BackupManifest): Record<string, unknown[]> {
  return manifest.data as unknown as Record<string, unknown[]>;
}

function parseBackupBytes(bytes: Uint8Array): ParsedBackup {
  let zip: Record<string, Uint8Array>;
  try {
    zip = unzipSync(bytes);
  } catch {
    throw new AppError("BACKUP_INVALID", "这个文件不是有效的 LIFE / SIM 备份包（ZIP）");
  }
  const manifestBytes = zip["backup.json"];
  if (!manifestBytes) {
    throw new AppError("BACKUP_INVALID", "备份包中缺少 backup.json");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(strFromU8(manifestBytes));
  } catch {
    throw new AppError("BACKUP_INVALID", "备份包中的 backup.json 无法解析");
  }
  const formatCheck = z
    .object({ format: z.literal(BACKUP_FORMAT), dbVersion: z.number().int() })
    .passthrough()
    .safeParse(raw);
  if (!formatCheck.success) {
    throw new AppError("BACKUP_INVALID", "这不是 LIFE / SIM 的备份文件，或文件已损坏");
  }
  if (formatCheck.data.dbVersion > DB_VERSION) {
    throw new AppError(
      "BACKUP_VERSION_UNSUPPORTED",
      `备份来自更新版本的应用（数据库 v${formatCheck.data.dbVersion}），当前仅支持 v${DB_VERSION}，请先升级应用`,
    );
  }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new AppError(
      "BACKUP_INVALID",
      `备份文件结构不完整：${issue.path.join(".")} ${issue.message}`,
    );
  }
  const manifest = parsed.data as BackupManifest;

  for (const table of BUSINESS_TABLES) {
    const schema = RECORD_SCHEMAS[table];
    // 旧版本备份可能没有后来新增的表（如 notes），按空表处理
    const rows = dataOf(manifest)[table] ?? [];
    for (let i = 0; i < rows.length; i++) {
      const checked = schema.safeParse(rows[i]);
      if (!checked.success) {
        const issue = checked.error.issues[0];
        throw new AppError(
          "BACKUP_INVALID",
          `备份数据 ${table}[${i}] 格式错误：${issue.path.join(".")} ${issue.message}`,
        );
      }
    }
  }

  const warnings: string[] = [];
  if (formatCheck.data.dbVersion < DB_VERSION) {
    const present = dataOf(manifest);
    const absent = BUSINESS_TABLES.filter((table) => !(table in present));
    const newerNote = absent.length
      ? `备份中缺少后来新增的表（${absent.join("、")}），导入后这些数据在本设备上会为空。`
      : "";
    warnings.push(
      `这份备份来自旧版本（数据库 v${formatCheck.data.dbVersion}，当前 v${DB_VERSION}）。${newerNote}导入会替换本机当前数据，建议导入前先导出一份当前备份。`,
    );
  }
  // 检查图片文件是否齐全
  for (const meta of manifest.data.files) {
    const entry = zip[meta.path];
    if (!entry) {
      throw new AppError("BACKUP_INVALID", `备份包缺少图片文件：${meta.path}`);
    }
    if (entry.byteLength !== meta.size) {
      warnings.push(`图片 ${meta.name} 的大小与记录不一致，已按实际文件恢复`);
    }
  }

  // 引用完整性检查：清理指向不存在对象的房间摆放
  const ownedIds = new Set(manifest.data.userCollectibles.map((r) => (r as { id: string }).id));
  const validRoomItems = manifest.data.roomItems.filter((row) => {
    const item = row as { slotId?: string; collectibleId?: string };
    const okSlot = Boolean(item.slotId && getSlot(item.slotId));
    const okCollectible = Boolean(item.collectibleId && ownedIds.has(item.collectibleId));
    if (!okSlot || !okCollectible) {
      warnings.push(`忽略了一条无效的房间摆放记录（${item.slotId ?? "?"}）`);
      return false;
    }
    return true;
  });
  manifest.data.roomItems = validRoomItems;

  const referencedPaths = new Set(manifest.data.files.map((f) => f.path));
  for (const key of Object.keys(zip)) {
    if (key !== "backup.json" && !referencedPaths.has(key)) {
      warnings.push(`备份包中有未登记的文件：${key}`);
    }
  }

  return { manifest, zip, warnings };
}

/** 导出为 ZIP：backup.json（全部业务数据、房间布局、设置、文件索引）+ files/*（图片 Blob） */
export async function exportBackupBlob(): Promise<Blob> {
  const database = getDb();
  try {
    const data: Record<string, unknown[]> = {};
    for (const table of BUSINESS_TABLES) {
      const rows = (await database.table(table).toArray()) as unknown[];
      data[table] = table === "files" ? [] : rows;
    }
    const fileRecords = (await database.files.toArray()).map((f) => ({
      id: f.id,
      name: f.name,
      type: f.type,
      size: f.size,
      createdAt: f.createdAt,
      blob: f.blob,
    }));
    data.files = fileRecords.map(({ blob: _blob, ...meta }) => ({
      ...meta,
      path: `files/${meta.id}`,
    }));

    const manifest = {
      format: BACKUP_FORMAT,
      appVersion: APP_VERSION,
      dbVersion: DB_VERSION,
      exportedAt: nowIso(),
      data,
    };
    const validated = backupSchema.parse(manifest);
    const entries: Record<string, Uint8Array> = {
      "backup.json": strToU8(JSON.stringify(validated, null, 2)),
    };
    for (const file of fileRecords) {
      const buffer = await file.blob.arrayBuffer();
      entries[`files/${file.id}`] = new Uint8Array(buffer);
    }
    const zipped = zipSync(entries, { level: 4 });
    const copy = new ArrayBuffer(zipped.byteLength);
    new Uint8Array(copy).set(zipped);
    return new Blob([copy], { type: "application/zip" });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("STORAGE_ERROR", "导出备份失败", error);
  }
}

export function backupFileName(): string {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  return `life-sim-backup-${stamp}.zip`;
}

/** 仅校验并预览备份内容，不修改本地数据 */
export async function inspectBackup(source: Blob | ArrayBuffer | Uint8Array): Promise<BackupSummary> {
  const bytes = await readBytes(source);
  const parsed = parseBackupBytes(bytes);
  return summarize(parsed.manifest, parsed.warnings);
}

/**
 * 导入备份：整体覆盖本地数据（单事务，失败自动回滚，不会留下半套数据）。
 * 调用方必须先向用户展示预览并二次确认。
 */
export async function importBackup(source: Blob | ArrayBuffer | Uint8Array): Promise<BackupSummary> {
  const bytes = await readBytes(source);
  const parsed = parseBackupBytes(bytes);
  const { manifest, zip, warnings } = parsed;
  const database = getDb();

  try {
    await database.transaction(
      "rw",
      BUSINESS_TABLES.map((name) => database.table(name)),
      async () => {
        const data = dataOf(manifest);
        for (const table of BUSINESS_TABLES) {
          await database.table(table).clear();
          if (table === "files") continue;
          // 旧版本备份可能没有后来新增的表（如 notes），按空表处理
          const rows = data[table] ?? [];
          if (rows.length) await database.table(table).bulkPut(rows);
        }
        const blobs = manifest.data.files.map((meta) => {
          const entry = zip[meta.path];
          const buffer = new ArrayBuffer(entry.byteLength);
          new Uint8Array(buffer).set(entry);
          return {
            id: meta.id,
            name: meta.name,
            type: meta.type,
            size: entry.byteLength,
            createdAt: meta.createdAt,
            blob: new Blob([buffer], { type: meta.type }),
          };
        });
        if (blobs.length) await database.files.bulkPut(blobs);
      },
    );
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("STORAGE_ERROR", "导入失败，已回滚，本地原有数据未被修改", error);
  }

  await initializeDatabase();
  return summarize(manifest, warnings);
}

/** 浏览器端触发下载（Node 测试环境不调用） */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export { toAppError };
