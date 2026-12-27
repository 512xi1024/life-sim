import { z } from "zod";
import { AppError } from "./errors";
import { isValidDateKey } from "./date";

const dateKey = z
  .string()
  .refine(isValidDateKey, { message: "日期格式应为 YYYY-MM-DD" });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: `文字长度不能超过 ${max} 个字符` })
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined));

export const repeatRuleSchema = z
  .object({
    frequency: z.enum(["daily", "weekly", "monthly"]),
    interval: z.number().int().min(1).max(99),
    weekdays: z.array(z.number().int().min(0).max(6)).optional(),
    monthDay: z.number().int().min(1).max(31).optional(),
    endDate: dateKey.optional(),
  })
  .superRefine((rule, ctx) => {
    if (rule.frequency === "weekly" && !rule.weekdays?.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "每周重复至少选择一天",
        path: ["weekdays"],
      });
    }
    if (rule.endDate) {
      const today = new Date().toISOString().slice(0, 10);
      if (rule.endDate < today) {
        // 允许过去日期仅作提示，不拦截
      }
    }
  });

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "请填写任务标题").max(80, "标题不能超过 80 个字符"),
  description: optionalText(1000),
  category: z.enum(["study", "work", "health", "life", "creative", "other"]),
  dueDate: dateKey.optional(),
  projectId: z.string().optional(),
  /** 完成后从该奖励套装抽取收藏品（套装为系统内置，见 domain/rewardSets） */
  rewardSetId: z.string().optional(),
  repeat: repeatRuleSchema.optional(),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1, "请填写任务标题").max(80, "标题不能超过 80 个字符"),
  description: optionalText(1000),
  category: z.enum(["study", "work", "health", "life", "creative", "other"]),
  dueDate: dateKey.optional(),
  projectId: z.string().optional(),
  rewardSetId: z.string().optional(),
});

export const updateTaskTemplateSchema = z.object({
  title: z.string().trim().min(1, "请填写任务标题").max(80),
  description: optionalText(1000),
  category: z.enum(["study", "work", "health", "life", "creative", "other"]),
  projectId: z.string().optional(),
  rewardSetId: z.string().optional(),
  repeat: repeatRuleSchema,
});

export const createProjectSchema = z.object({
  title: z.string().trim().min(1, "请填写项目名称").max(60, "名称不能超过 60 个字符"),
  description: z.string().trim().max(2000).optional().default(""),
  cover: z.string().optional().default("hill"),
  themeColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "主题色应为 #RRGGBB")
    .optional()
    .default("#A8B99D"),
  /** 长期项目奖励套装：点亮节点时必定发放一件尚未拥有的收藏品 */
  rewardSetId: z.string().optional(),
});

export const updateProjectSchema = createProjectSchema.partial();

export const createNodeSchema = z.object({
  projectId: z.string().min(1),
  title: z.string().trim().min(1, "请填写节点名称").max(60),
  content: optionalText(1000),
  type: z.enum(["start", "explore", "experience", "work", "reflection"]),
  positionX: z.number().min(0).max(2000),
  positionY: z.number().min(0).max(1200),
});

export const updateNodeSchema = z.object({
  title: z.string().trim().min(1, "请填写节点名称").max(60).optional(),
  content: optionalText(1000),
  type: z.enum(["start", "explore", "experience", "work", "reflection"]).optional(),
  status: z.enum(["unexplored", "explored"]).optional(),
  positionX: z.number().min(0).max(2000).optional(),
  positionY: z.number().min(0).max(1200).optional(),
});

export const createMomentSchema = z
  .object({
    title: optionalText(80),
    content: optionalText(5000),
    mood: optionalText(40),
    location: optionalText(80),
    createdAt: z.string().optional(),
    tagNames: z.array(z.string().trim().min(1).max(20)).max(10).optional(),
    projectIds: z.array(z.string()).max(10).optional(),
    fileIds: z.array(z.string()).max(9).optional(),
  })
  .refine((data) => Boolean(data.title || data.content || data.fileIds?.length), {
    message: "至少填写文字或添加一张图片",
  });

export const updateMomentSchema = z
  .object({
    title: z.string().trim().max(80, "标题不能超过 80 个字符").optional(),
    content: z.string().trim().max(5000, "文字不能超过 5000 个字符").optional(),
    mood: z.string().trim().max(40).optional(),
    location: z.string().trim().max(80).optional(),
    createdAt: z.string().optional(),
    tagNames: z.array(z.string().trim().min(1).max(20)).max(10).optional(),
    projectIds: z.array(z.string()).max(10).optional(),
    fileIds: z.array(z.string()).max(9, "最多添加 9 张图片").optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.content !== undefined ||
      data.mood !== undefined ||
      data.location !== undefined ||
      data.fileIds !== undefined ||
      data.tagNames !== undefined ||
      data.projectIds !== undefined ||
      data.createdAt !== undefined,
    { message: "没有可保存的修改" },
  );

export const momentFilterSchema = z.object({
  keyword: z.string().optional(),
  tagId: z.string().optional(),
  projectId: z.string().optional(),
  dateFrom: dateKey.optional(),
  dateTo: dateKey.optional(),
});

/** 笔记本：一页笔记 */
export const createNoteSchema = z
  .object({
    title: optionalText(80),
    content: z.string().trim().max(10000, { message: "笔记内容不能超过 10000 个字符" }),
  })
  .refine((data) => data.content.trim().length > 0, { message: "笔记内容不能为空" });

export const updateNoteSchema = z
  .object({
    title: optionalText(80),
    content: z
      .string()
      .trim()
      .min(1, "笔记内容不能为空")
      .max(10000, { message: "笔记内容不能超过 10000 个字符" })
      .optional(),
  })
  .refine((data) => data.title !== undefined || data.content !== undefined, {
    message: "没有可保存的修改",
  });

export const profileSchema = z.object({
  nickname: z.string().trim().min(1, "请填写昵称").max(24, "昵称不能超过 24 个字符"),
  bio: z.string().trim().max(200, "简介不能超过 200 个字符"),
  interests: z.array(z.string().trim().min(1).max(16)).max(12),
});

export const userCollectibleSchema = z.object({
  id: z.string(),
  templateId: z.string(),
  obtainedAt: z.string(),
  sourceType: z.enum(["task", "moment", "project", "manual"]),
  sourceId: z.string().optional(),
  ruleId: z.string().optional(),
  personalStory: z.string().optional(),
  /** 修改1：earned=已验证（番茄钟专注完成），pending=待验证（任务被重开/删除） */
  status: z.enum(["earned", "pending"]).optional(),
  focusSessionId: z.string().optional(),
});

export const unlockRuleSchema = z.object({
  id: z.string(),
  collectibleTemplateId: z.string(),
  type: z.enum([
    "task_completion_count",
    "task_specific_completion_count",
    "moment_count",
    "project_node_count",
    "project_archived",
  ]),
  targetValue: z.number().int().min(1).optional(),
  filters: z.record(z.string()).optional(),
  enabled: z.boolean(),
});

export const collectibleTemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(["daily", "interest", "memory", "friendship", "special", "furniture"]),
  description: z.string(),
  imageUrl: z.string(),
  silhouetteUrl: z.string().optional(),
  rarity: z.string().optional(),
  unlockRuleId: z.string().optional(),
  displaySlots: z.array(z.string()),
  accent: z.string().optional(),
});

export const friendSchema = z.object({
  id: z.string(),
  name: z.string(),
  avatarColor: z.string(),
  avatarEmoji: z.string(),
  bio: z.string(),
  statusText: z.string(),
  interests: z.array(z.string()),
  roomItems: z.array(
    z.object({ slotId: z.string(), templateId: z.string() }),
  ),
  challenge: z
    .object({
      title: z.string(),
      description: z.string(),
      progress: z.number(),
      target: z.number(),
    })
    .optional(),
  /** 是否是自己添加的好友（缺省为内置演示好友） */
  custom: z.boolean().optional(),
  /** 联机好友码（如 MW-7K3Q） */
  friendCode: z.string().optional(),
  /** 演示用在线状态（联机为本地模拟） */
  online: z.boolean().optional(),
});

/** 添加 / 编辑好友时的表单输入 */
export const friendInputSchema = z.object({
  name: z.string().trim().min(1, "请填写好友昵称").max(24, "昵称不能超过 24 个字符"),
  avatarEmoji: z.string().trim().min(1, "请选择一个头像").max(8, "头像最多可填 8 个字符"),
  avatarColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "头像颜色格式不正确（如 #D8A68B）"),
  statusText: z.string().trim().max(40, "状态不能超过 40 个字符"),
  bio: z.string().trim().max(200, "简介不能超过 200 个字符"),
  interests: z
    .array(z.string().trim().min(1, "兴趣标签不能为空").max(16, "单个兴趣标签不能超过 16 个字符"))
    .max(8, "兴趣标签最多 8 个"),
});

export type FriendInput = z.infer<typeof friendInputSchema>;

export const backupSchema = z.object({
  format: z.literal("life-sim-backup"),
  appVersion: z.string(),
  dbVersion: z.number().int().min(1),
  exportedAt: z.string(),
  data: z.object({
    tasks: z.array(z.unknown()),
    taskLogs: z.array(z.unknown()),
    taskTemplates: z.array(z.unknown()),
    taskOccurrences: z.array(z.unknown()),
    projects: z.array(z.unknown()),
    projectNodes: z.array(z.unknown()),
    projectNodeLinks: z.array(z.unknown()),
    moments: z.array(z.unknown()),
    momentImages: z.array(z.unknown()),
    tags: z.array(z.unknown()),
    momentTags: z.array(z.unknown()),
    momentProjects: z.array(z.unknown()),
    collectibleTemplates: z.array(z.unknown()),
    userCollectibles: z.array(z.unknown()),
    unlockRules: z.array(z.unknown()),
    roomItems: z.array(z.unknown()),
    friends: z.array(z.unknown()),
    messages: z.array(z.unknown()),
    settings: z.array(z.unknown()),
    /** v2 新增；旧版本备份可能缺失，导入时按空表处理 */
    notes: z.array(z.unknown()).optional(),
    /** v3 新增（番茄钟专注会话）；旧版本备份可能缺失，导入时按空表处理 */
    focusSessions: z.array(z.unknown()).optional(),
    files: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        type: z.string(),
        size: z.number(),
        createdAt: z.string(),
        /** zip 包内路径，导入时还原 Blob */
        path: z.string(),
      }),
    ),
  }),
});

export type BackupManifest = z.infer<typeof backupSchema>;

/** 解析并抛出统一的 AppError */
export function parseWithSchema<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.length ? `${issue.path.join(".")}：` : "";
    throw new AppError("VALIDATION_ERROR", `${path}${issue.message}`, result.error.issues);
  }
  return result.data;
}