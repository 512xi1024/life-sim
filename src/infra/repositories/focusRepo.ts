import { getDb } from "../db";
import type { FocusSession } from "../../types";

/**
 * 专注会话数据访问（修改1）：真实走完倒计时的番茄钟记录。
 * 任务系收藏品的解锁进度与奖励掉落只认这张表——直接划掉任务不产生专注会话。
 */
export const focusRepo = {
  async listSessions(taskId?: string): Promise<FocusSession[]> {
    const sessions = taskId
      ? await getDb().focusSessions.where("taskId").equals(taskId).toArray()
      : await getDb().focusSessions.toArray();
    return sessions.sort((a, b) => b.endedAt.localeCompare(a.endedAt));
  },
  async addSession(session: FocusSession): Promise<void> {
    await getDb().focusSessions.add(session);
  },
};