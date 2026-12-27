import { createId } from "../domain/id";
import { focusRepo } from "../infra/repositories/focusRepo";
import { taskRepo } from "../infra/repositories/taskRepo";
import { collectionService } from "./collectionService";
import { furnitureService } from "./furnitureService";
import { rewardService } from "./rewardService";
import { unlockService } from "./unlockService";
import { wardrobeService } from "./wardrobeService";
import type { FocusSession } from "../types";

export type FocusCompletedListener = (session: FocusSession) => void;

/**
 * 专注服务（修改1）：任务系收藏品解锁与奖励掉落的唯一可信入口。
 * 只有番茄钟倒计时真实走完（focus.completed）才会调用；直接划掉任务不经过这里，因而不产生任何奖励。
 * 不引入可见的能量/法力数值系统——单次专注时长只作为隐藏概率权重：
 * 越久越容易掉落自己没有的或更高品级的东西（套装收藏品 / 衣橱部件 / 家具三条轨道一致）。
 */
class FocusService {
  private listeners = new Set<FocusCompletedListener>();

  subscribe(listener: FocusCompletedListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(session: FocusSession): void {
    for (const listener of this.listeners) {
      try {
        listener(session);
      } catch {
        // 监听者异常不影响专注记录流程
      }
    }
  }

  /**
   * 记录一次真实完成的番茄钟专注，并发放对应奖励。
   * @param input.taskId 关联任务 id；自由专注（未绑定任务）传空字符串
   * @param input.durationMs 专注时长（毫秒），驱动时长→稀有度隐藏权重
   */
  async recordCompletedFocus(input: {
    taskId?: string;
    /** 本轮对齐的长期目标 id（直接选择长期目标或它的节点时传入，仅用于溯源） */
    projectId?: string;
    /** 本轮对齐的长期目标节点 id */
    nodeId?: string;
    /** 本轮目标展示名（自由专注不传） */
    targetTitle?: string;
    startedAt: string;
    endedAt: string;
    durationMs: number;
  }): Promise<FocusSession> {
    const session: FocusSession = {
      id: createId("fs"),
      taskId: input.taskId ?? "",
      startedAt: input.startedAt,
      endedAt: input.endedAt,
      durationMs: Math.max(0, input.durationMs),
      ...(input.projectId ? { projectId: input.projectId } : {}),
      ...(input.nodeId ? { nodeId: input.nodeId } : {}),
      ...(input.targetTitle ? { targetTitle: input.targetTitle } : {}),
    };
    await focusRepo.addSession(session);

    if (!session.taskId) {
      // 自由专注：只记录历史，不发奖励
      this.notify(session);
      return session;
    }

    const task = await taskRepo.getTask(session.taskId);
    if (!task) {
      // 任务已不存在（被删除）：会话保留为历史，不发奖励
      this.notify(session);
      return session;
    }

    // 若该任务此前有「待验证」收藏品（曾被重开/删除），重新专注后恢复为已验证
    await collectionService.markTaskCollectiblesEarned(session.taskId);

    // 1) 规则解锁（任务系规则现在只认专注会话）
    await unlockService.handleEvent({ type: "focus.completed", task, session });
    // 2) 套装掉落（时长越长越容易出未拥有的 / 更高品级 + 专注会话溯源）
    await rewardService.grantTaskReward(task, Math.random, {
      durationMs: session.durationMs,
      focusSessionId: session.id,
    });
    // 3) 衣橱掉落（同样绑定真实专注；时长越长越容易触发、越容易出未拥有的与限定部件；由 App 订阅后弹 toast）
    await wardrobeService.rollDrop({ durationMs: session.durationMs });
    // 4) 家具轨道掉落（三大类之一，25 分钟基线约 25% 概率、只抽未拥有，时长越长概率与品质越高；可摆进房间/替换）
    await furnitureService.rollDrop(session.taskId, {
      durationMs: session.durationMs,
      focusSessionId: session.id,
    });

    this.notify(session);
    return session;
  }

  /**
   * 记录一次中途结束的专注（用户主动「结束本轮」/切换模式/退出房间时）：
   * 只保留已专注时长用于今日统计，不算完成一轮、不触发任何奖励与解锁。
   */
  async recordInterruptedFocus(input: {
    taskId?: string;
    projectId?: string;
    nodeId?: string;
    targetTitle?: string;
    startedAt: string;
    endedAt: string;
    durationMs: number;
  }): Promise<FocusSession> {
    const session: FocusSession = {
      id: createId("fs"),
      taskId: input.taskId ?? "",
      startedAt: input.startedAt,
      endedAt: input.endedAt,
      durationMs: Math.max(0, input.durationMs),
      interrupted: true,
      ...(input.projectId ? { projectId: input.projectId } : {}),
      ...(input.nodeId ? { nodeId: input.nodeId } : {}),
      ...(input.targetTitle ? { targetTitle: input.targetTitle } : {}),
    };
    await focusRepo.addSession(session);
    return session;
  }

  /**
   * 今日已完成的专注轮数 / 总分钟（自习室「今日已完成」统计，替换原硬编码）。
   * rounds 只数真正走完的轮次；minutes 包含中途结束的专注时长。
   */
  async getTodayStats(dateStr: string): Promise<{ rounds: number; minutes: number }> {
    const sessions = await focusRepo.listSessions();
    const today = sessions.filter((s) => s.endedAt.slice(0, 10) === dateStr);
    const minutes = Math.round(today.reduce((sum, s) => sum + s.durationMs, 0) / 60000);
    const rounds = today.filter((s) => !s.interrupted).length;
    return { rounds, minutes };
  }
}

export const focusService = new FocusService();