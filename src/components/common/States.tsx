import type { ReactNode } from "react";

export function LoadingState({ label = "正在整理…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-ink-soft" role="status">
      <span className="h-7 w-7 rounded-full border-[3px] border-sage/40 border-t-forest animate-spin" aria-hidden />
      <span className="text-[13px]">{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="card card-pad flex flex-col items-center gap-3 py-8 text-center" role="alert">
      <div className="text-[15px] font-semibold text-ink">出了点小问题</div>
      <p className="text-[13px] text-ink-soft max-w-[420px] break-words">{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>
          再试一次
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${compact ? "py-6" : "py-10"} px-4`}
    >
      {icon && (
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-paper-deep/70 text-ink-soft">
          {icon}
        </div>
      )}
      <div className="font-serif text-[16px] font-bold text-ink">{title}</div>
      {description && <p className="mt-1 max-w-[340px] text-[13px] leading-relaxed text-ink-soft">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
