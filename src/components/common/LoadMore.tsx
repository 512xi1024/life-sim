import { ChevronDown } from "lucide-react";

interface LoadMoreProps {
  hasMore: boolean;
  shown: number;
  total: number;
  onLoadMore: () => void;
  loading?: boolean;
  label?: string;
}

/** 分页（加载更多）组件：列表默认只显示部分，按需追加 */
export function LoadMore({ hasMore, shown, total, onLoadMore, loading = false, label = "加载更多" }: LoadMoreProps) {
  if (total === 0) return null;
  return (
    <div className="mt-4 flex flex-col items-center gap-1.5">
      <span className="text-[12px] text-ink-faint">
        已显示 {Math.min(shown, total)} / {total}
      </span>
      {hasMore && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLoadMore} disabled={loading}>
          {loading ? "加载中…" : label}
          {!loading && <ChevronDown size={16} aria-hidden />}
        </button>
      )}
    </div>
  );
}
