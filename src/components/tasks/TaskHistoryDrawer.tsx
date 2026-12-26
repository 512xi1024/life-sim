import { CheckCircle2, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { formatDateTimeLabel } from "../../domain/date";
import { errorMessage } from "../../domain/errors";
import { taskService } from "../../services/taskService";
import type { Task, TaskLog } from "../../types";
import { Drawer } from "../common/Drawer";
import { EmptyState, ErrorState, LoadingState } from "../common/States";

interface TaskHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  task: Task | null;
}

/** 任务完成历史：完成与撤销都会追加记录，原始记录永不删除 */
export function TaskHistoryDrawer({ open, onClose, task }: TaskHistoryDrawerProps) {
  const [logs, setLogs] = useState<TaskLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !task) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    taskService
      .getTaskLogs(task.id)
      .then((result) => {
        if (!cancelled) setLogs(result);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, task]);

  const completedCount = logs.filter((log) => log.action === "completed").length;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="完成历史"
      subtitle={task ? `「${task.title}」· 累计完成 ${completedCount} 次` : undefined}
    >
      {loading && <LoadingState label="读取历史记录…" />}
      {!loading && error && <ErrorState message={error} />}
      {!loading && !error && logs.length === 0 && (
        <EmptyState
          compact
          title="还没有操作记录"
          description="完成任务后，这里会记录每一次完成与撤销，不会删除旧记录。"
        />
      )}
      {!loading && !error && logs.length > 0 && (
        <ol className="relative ml-2 border-l-2 border-ink/10 pl-4">
          {logs.map((log) => (
            <li key={log.id} className="relative pb-4 last:pb-0">
              <span
                className={`absolute -left-[25px] top-0.5 flex h-5 w-5 items-center justify-center rounded-full ${
                  log.action === "completed" ? "bg-forest text-white" : "bg-terracotta text-white"
                }`}
                aria-hidden
              >
                {log.action === "completed" ? <CheckCircle2 size={13} /> : <RotateCcw size={12} />}
              </span>
              <div className="text-[14px] font-semibold text-ink">
                {log.action === "completed" ? "完成任务" : "撤销完成"}
              </div>
              <div className="text-[12px] text-ink-soft">{formatDateTimeLabel(log.createdAt)}</div>
            </li>
          ))}
        </ol>
      )}
    </Drawer>
  );
}
