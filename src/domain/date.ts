import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
  startOfDay,
} from "date-fns";
import type { ISODate, RepeatRule } from "../types";

export function toDateKey(date: Date): ISODate {
  return format(date, "yyyy-MM-dd");
}

export function todayKey(): ISODate {
  return toDateKey(new Date());
}

export function parseDateKey(value: ISODate): Date {
  const parsed = parseISO(value);
  if (!isValid(parsed)) {
    throw new Error(`无效日期：${value}`);
  }
  return startOfDay(parsed);
}

export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return isValid(parseISO(value));
}

export function formatDateLabel(value: string | undefined): string {
  if (!value) return "";
  const date = parseISO(value);
  if (!isValid(date)) return value;
  return format(date, "M月d日");
}

export function formatDateTimeLabel(value: string): string {
  const date = parseISO(value);
  if (!isValid(date)) return value;
  return format(date, "yyyy年M月d日 HH:mm");
}

export function formatShortDateTime(value: string): string {
  const date = parseISO(value);
  if (!isValid(date)) return value;
  return format(date, "M月d日 HH:mm");
}

/** 某一天是否命中重复规则（起始日之前不命中） */
export function repeatMatchesDate(
  rule: RepeatRule,
  startDate: ISODate,
  date: ISODate,
): boolean {
  const start = parseDateKey(startDate);
  const target = parseDateKey(date);
  const diff = differenceInCalendarDays(target, start);
  if (diff < 0) return false;
  if (rule.endDate && date > rule.endDate) return false;

  const interval = Math.max(1, rule.interval || 1);

  if (rule.frequency === "daily") {
    return diff % interval === 0;
  }

  if (rule.frequency === "weekly") {
    const weekdays = rule.weekdays?.length ? rule.weekdays : [start.getDay()];
    if (!weekdays.includes(target.getDay())) return false;
    const startWeek = startOfDay(addDays(start, -start.getDay()));
    const targetWeek = startOfDay(addDays(target, -target.getDay()));
    const weeks = Math.round(differenceInCalendarDays(targetWeek, startWeek) / 7);
    return weeks % interval === 0;
  }

  // monthly
  const monthDiff =
    (target.getFullYear() - start.getFullYear()) * 12 +
    (target.getMonth() - start.getMonth());
  if (monthDiff < 0 || monthDiff % interval !== 0) return false;
  const day = rule.monthDay ?? start.getDate();
  return target.getDate() === day;
}

/** 生成 [rangeStart, rangeEnd] 内（含端点）命中的日期列表，最多返回 limit 天 */
export function expandRepeatDates(
  rule: RepeatRule,
  startDate: ISODate,
  rangeStart: ISODate,
  rangeEnd: ISODate,
  limit = 400,
): ISODate[] {
  const result: ISODate[] = [];
  let cursor = parseDateKey(rangeStart);
  const end = parseDateKey(rangeEnd);
  const hardEnd = rule.endDate ? parseDateKey(rule.endDate) : end;
  const last = hardEnd < end ? hardEnd : end;
  let guard = 0;
  while (cursor <= last && guard < limit + 366) {
    guard += 1;
    const key = toDateKey(cursor);
    if (repeatMatchesDate(rule, startDate, key)) result.push(key);
    if (result.length >= limit) break;
    cursor = addDays(cursor, 1);
  }
  return result;
}

export function describeRepeat(rule: RepeatRule | undefined): string {
  if (!rule) return "不重复";
  const interval = Math.max(1, rule.interval || 1);
  if (rule.frequency === "daily") {
    return interval === 1 ? "每天" : `每 ${interval} 天`;
  }
  if (rule.frequency === "weekly") {
    const names = ["日", "一", "二", "三", "四", "五", "六"];
    const days = (rule.weekdays ?? []).slice().sort().map((d) => `周${names[d]}`);
    const base = interval === 1 ? "每周" : `每 ${interval} 周`;
    return days.length ? `${base} ${days.join("、")}` : base;
  }
  const day = rule.monthDay ? ` ${rule.monthDay} 日` : "";
  return (interval === 1 ? "每月" : `每 ${interval} 个月`) + day;
}

export function monthStartKey(date: Date): ISODate {
  return format(date, "yyyy-MM-01");
}

export function addMonthsKey(dateKey: ISODate, amount: number): ISODate {
  return toDateKey(addMonths(parseDateKey(dateKey), amount));
}
