import type { RepeatFrequency, RepeatRule } from "../../types";

export interface RepeatDraft {
  frequency: RepeatFrequency;
  interval: number;
  weekdays: number[];
  monthDay: number;
  endDate: string;
}

export function defaultRepeatDraft(): RepeatDraft {
  const now = new Date();
  return {
    frequency: "weekly",
    interval: 1,
    weekdays: [now.getDay()],
    monthDay: now.getDate() || 1,
    endDate: "",
  };
}

export function toRepeatRule(draft: RepeatDraft): RepeatRule {
  return {
    frequency: draft.frequency,
    interval: Math.max(1, Math.round(draft.interval || 1)),
    weekdays: draft.frequency === "weekly" ? draft.weekdays : undefined,
    monthDay: draft.frequency === "monthly" ? draft.monthDay : undefined,
    endDate: draft.endDate || undefined,
  };
}

export function fromRepeatRule(rule: RepeatRule): RepeatDraft {
  return {
    frequency: rule.frequency,
    interval: rule.interval,
    weekdays: rule.weekdays?.length ? rule.weekdays : [new Date().getDay()],
    monthDay: rule.monthDay ?? (new Date().getDate() || 1),
    endDate: rule.endDate ?? "",
  };
}
