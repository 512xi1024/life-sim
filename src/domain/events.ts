import type { FocusSession, Moment, Project, ProjectNode, Task } from "../types";

/** 领域事件：Application Service 写入业务数据后发布，UnlockService 订阅处理 */
export type DomainEvent =
  | { type: "task.completed"; task: Task }
  | { type: "task.reopened"; task: Task }
  | { type: "focus.completed"; task: Task; session: FocusSession }
  | { type: "moment.created"; moment: Moment }
  | { type: "project.node.explored"; node: ProjectNode }
  | { type: "project.archived"; project: Project };

export type UnlockableEvent = Exclude<DomainEvent, { type: "task.reopened" }>;
export type UnlockRuleType = import("../types").UnlockRuleType;

/** 某类事件会触发哪些解锁规则类型 */
export const EVENT_RULE_TYPES: Record<DomainEvent["type"], UnlockRuleType[]> = {
  // 修改1：直接划掉任务不再触发任何任务系解锁——奖励只认番茄钟真实专注完成（focus.completed）。
  "task.completed": [],
  "task.reopened": [],
  "focus.completed": ["task_completion_count", "task_specific_completion_count"],
  "moment.created": ["moment_count"],
  "project.node.explored": ["project_node_count"],
  "project.archived": ["project_archived"],
};
