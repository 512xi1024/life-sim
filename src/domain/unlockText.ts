import { describeRepeat } from "./date";
import type { UnlockRule } from "../types";
import { TASK_CATEGORY_LABELS, type TaskCategory } from "../types";

/** 将解锁规则转为用户可读的条件说明 */
export function describeRule(rule: UnlockRule | undefined, targetOverride?: number): string {
  if (!rule) return "通过特别的方式获得";
  const target = targetOverride ?? rule.targetValue ?? 1;
  const f = rule.filters ?? {};
  switch (rule.type) {
    case "task_completion_count":
      // 修改1：进度只认番茄钟真实专注，文案同步为「专注」口径
      return `累计番茄钟专注 ${target} 次`;
    case "task_specific_completion_count": {
      const scope: string[] = [];
      if (f.category) scope.push(`${TASK_CATEGORY_LABELS[f.category as TaskCategory] ?? f.category}类`);
      if (f.keyword) scope.push(`标题包含「${f.keyword}」的`);
      return `对${scope.join("") || "指定"}任务累计番茄钟专注 ${target} 次`;
    }
    case "moment_count": {
      const scope = f.tag ? `带「${f.tag}」标签的` : f.keyword ? `包含「${f.keyword}」的` : "";
      return `记录 ${target} 条${scope}生活瞬间`;
    }
    case "project_node_count":
      return `点亮 ${target} 个项目探索节点`;
    case "project_archived":
      return `归档 ${target} 个长期项目`;
    default:
      return "满足特别条件后获得";
  }
}

export { describeRepeat };
