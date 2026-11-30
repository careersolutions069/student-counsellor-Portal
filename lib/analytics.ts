import { z } from "zod";

export type Metrics = {
  attempts: number; students_called: number; students_reached: number; interested: number;
  invited_activity: number; attended_activity: number;
  enquiries: number; invited: number; attended: number; registered: number; confirmed: number;
};
export type BranchAnalytics = { id: string; name: string; is_active: boolean; mode: "manual" | "company" | "direct"; current: Metrics; previous: Metrics };
export type CallerAnalytics = {
  id: string; full_name: string; is_active: boolean; attempts: number; students_called: number;
  students_reached: number; interested: number; visits_booked: number; callbacks_due: number;
};
export type Analytics = {
  scope: string | null; from: string; to: string; previous_from: string; previous_to: string;
  branches: BranchAnalytics[]; total: { current: Metrics; previous: Metrics };
  trend: { day: string; attempts: number; enquiries: number }[];
  callers: CallerAnalytics[];
  actions: { overdue_callbacks: number; interested_waiting: number; missed_visits: number; as_of: string };
};
export const QUEUES = {
  overdue_callbacks: "Overdue callbacks",
  interested_waiting: "Interested students waiting for a visit",
  missed_visits: "Missed visits awaiting re-invitation",
} as const;
export type QueueKind = keyof typeof QUEUES;

export const RANGES = { today: "Today", "7": "Last 7 days", "30": "Last 30 days", custom: "Custom dates" } as const;
export type Range = keyof typeof RANGES;

/** Today's date in India, as YYYY-MM-DD. */
export function indiaToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
/** Selected period in India dates. Invalid or over-long custom ranges fall back to the last 7 days. */
export function analyticsPeriod(query: { range?: string; from?: string; to?: string }, now = new Date()) {
  const today = indiaToday(now);
  const range: Range = (Object.keys(RANGES) as Range[]).includes(query.range as Range) ? (query.range as Range) : "7";
  if (range === "custom") {
    const from = z.iso.date().safeParse(query.from);
    const to = z.iso.date().safeParse(query.to);
    if (from.success && to.success && from.data <= to.data && to.data <= today) {
      const span = (Date.parse(to.data) - Date.parse(from.data)) / 86400000;
      if (span <= 365) return { range, from: from.data, to: to.data, today };
    }
    return { range: "7" as Range, from: addDays(today, -6), to: today, today, invalid: true };
  }
  if (range === "today") return { range, from: today, to: today, today };
  return { range, from: addDays(today, -(Number(range) - 1)), to: today, today };
}
/** Share as a whole-number percentage, or "—" when there is no denominator. */
export function percent(part: number, whole: number) {
  return whole ? `${Math.round((part / whole) * 100)}%` : "—";
}
export function formatDay(day: string, withYear = true) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}
export function formatPeriod(from: string, to: string) {
  return from === to ? formatDay(from) : `${formatDay(from, from.slice(0, 4) !== to.slice(0, 4))} – ${formatDay(to)}`;
}
/** Change against the previous period, in words. */
export function change(current: number, previous: number) {
  if (current === previous) return "Same as the previous period";
  const diff = current - previous;
  return `${diff > 0 ? "+" : "−"}${Math.abs(diff)} vs previous period (${previous})`;
}
export const MODE_LABEL = { manual: "Manual desk", company: "Company calling", direct: "Direct calls" } as const;
