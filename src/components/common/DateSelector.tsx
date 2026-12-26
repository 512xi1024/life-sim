import { addDays } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { parseDateKey, toDateKey, todayKey } from "../../domain/date";

interface DateSelectorProps {
  value: string;
  onChange: (value: string) => void;
  /** 是否显示"今天"按钮 */
  showToday?: boolean;
}

/** 日期选择：前后一天 + 原生日期输入 + 回到今天（触控友好） */
export function DateSelector({ value, onChange, showToday = true }: DateSelectorProps) {
  const shift = (amount: number) => {
    try {
      onChange(toDateKey(addDays(parseDateKey(value), amount)));
    } catch {
      onChange(todayKey());
    }
  };

  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className="icon-btn solid shrink-0" onClick={() => shift(-1)} aria-label="前一天">
        <ChevronLeft size={19} />
      </button>
      <label className="relative min-w-0 flex-1 sm:flex-none">
        <span className="sr-only">选择日期</span>
        <CalendarDays
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft"
          aria-hidden
        />
        <input
          type="date"
          value={value}
          onChange={(event) => {
            if (event.target.value) onChange(event.target.value);
          }}
          className="input pl-9 min-w-[150px]"
        />
      </label>
      <button type="button" className="icon-btn solid shrink-0" onClick={() => shift(1)} aria-label="后一天">
        <ChevronRight size={19} />
      </button>
      {showToday && value !== todayKey() && (
        <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={() => onChange(todayKey())}>
          今天
        </button>
      )}
    </div>
  );
}
