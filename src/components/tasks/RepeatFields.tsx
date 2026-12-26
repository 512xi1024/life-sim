import { cx } from "../../utils/cx";
import type { RepeatDraft } from "./repeatDraft";

interface RepeatFieldsProps {
  value: RepeatDraft;
  onChange: (value: RepeatDraft) => void;
}

const WEEKDAYS = [
  { value: 1, label: "一" },
  { value: 2, label: "二" },
  { value: 3, label: "三" },
  { value: 4, label: "四" },
  { value: 5, label: "五" },
  { value: 6, label: "六" },
  { value: 0, label: "日" },
];

const FREQUENCIES: Array<{ value: RepeatDraft["frequency"]; label: string; unit: string }> = [
  { value: "daily", label: "每天", unit: "天" },
  { value: "weekly", label: "每周", unit: "周" },
  { value: "monthly", label: "每月", unit: "月" },
];

export function RepeatFields({ value, onChange }: RepeatFieldsProps) {
  const patch = (partial: Partial<RepeatDraft>) => onChange({ ...value, ...partial });
  const unit = FREQUENCIES.find((f) => f.value === value.frequency)?.unit ?? "天";

  const toggleWeekday = (day: number) => {
    const exists = value.weekdays.includes(day);
    const next = exists ? value.weekdays.filter((d) => d !== day) : [...value.weekdays, day];
    patch({ weekdays: next.sort((a, b) => a - b) });
  };

  return (
    <div className="rounded-2xl border border-ink/10 bg-paper/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        {FREQUENCIES.map((item) => (
          <button
            key={item.value}
            type="button"
            className={cx("chip chip-btn !min-h-[40px] !px-4", value.frequency === item.value && "selected")}
            onClick={() => patch({ frequency: item.value })}
          >
            {item.label}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-1.5 text-[13px] text-ink-soft">
          每
          <input
            type="number"
            min={1}
            max={99}
            value={value.interval}
            onChange={(event) => patch({ interval: Math.min(99, Math.max(1, Number(event.target.value) || 1)) })}
            className="input !w-[64px] !min-h-[40px] text-center"
            aria-label="重复间隔"
          />
          {unit}
        </span>
      </div>

      {value.frequency === "weekly" && (
        <div className="mt-3">
          <span className="field-label">每周哪几天（可多选）</span>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((day) => {
              const active = value.weekdays.includes(day.value);
              return (
                <button
                  key={day.value}
                  type="button"
                  onClick={() => toggleWeekday(day.value)}
                  aria-pressed={active}
                  aria-label={`周${day.label}`}
                  className={cx(
                    "flex h-10 w-10 items-center justify-center rounded-full border text-[14px] font-semibold transition-colors",
                    active
                      ? "border-forest bg-forest text-white"
                      : "border-ink/15 bg-cream text-ink-soft hover:border-sage",
                  )}
                >
                  {day.label}
                </button>
              );
            })}
          </div>
          {value.weekdays.length === 0 && (
            <p className="mt-1.5 text-[12px] text-danger">请至少选择一天</p>
          )}
        </div>
      )}

      {value.frequency === "monthly" && (
        <div className="mt-3 flex items-center gap-2 text-[13px] text-ink-soft">
          每月
          <input
            type="number"
            min={1}
            max={31}
            value={value.monthDay}
            onChange={(event) => patch({ monthDay: Math.min(31, Math.max(1, Number(event.target.value) || 1)) })}
            className="input !w-[76px] !min-h-[40px] text-center"
            aria-label="每月第几天"
          />
          日（没有该日期的月份会跳过）
        </div>
      )}

      <div className="mt-3">
        <label className="field-label" htmlFor="repeat-end-date">
          结束日期（可选）
        </label>
        <input
          id="repeat-end-date"
          type="date"
          value={value.endDate}
          onChange={(event) => patch({ endDate: event.target.value })}
          className="input !min-h-[40px]"
        />
        <p className="field-hint">留空表示长期重复，可随时编辑或删除模板</p>
      </div>
    </div>
  );
}
