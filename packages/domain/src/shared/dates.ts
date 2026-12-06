/**
 * Civil-date helpers. All dates in the domain are ISO `yyyy-MM-dd` strings —
 * no timezone math, matching how banks report transactions.
 */

export type RecurrenceInterval = "weekly" | "monthly" | "quarterly" | "yearly";

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function addDays(iso: string, days: number): string {
  const d = fromIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

/** Add months, clamping the day (Jan 31 + 1 month = Feb 28/29). */
export function addMonthsClamped(iso: string, months: number): string {
  const d = fromIsoDate(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return toIsoDate(d);
}

export function addInterval(iso: string, interval: RecurrenceInterval): string {
  switch (interval) {
    case "weekly":
      return addDays(iso, 7);
    case "monthly":
      return addMonthsClamped(iso, 1);
    case "quarterly":
      return addMonthsClamped(iso, 3);
    case "yearly":
      return addMonthsClamped(iso, 12);
  }
}

/** First and last day of the month containing `iso`. */
export function monthRange(iso: string): { start: string; end: string } {
  const d = fromIsoDate(iso);
  const start = new Date(d.getFullYear(), d.getMonth(), 1);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { start: toIsoDate(start), end: toIsoDate(end) };
}

/**
 * The calendar year containing `iso`, as inclusive ISO bounds and a "2026"
 * label. The year panels (Reports, MCP) report on the calendar year: the
 * Brazilian tax year, and the only year this instance uses.
 */
export function calendarYearRange(iso: string): { start: string; end: string; label: string } {
  const year = fromIsoDate(iso).getFullYear();
  return { start: `${year}-01-01`, end: `${year}-12-31`, label: `${year}` };
}

export function isBefore(a: string, b: string): boolean {
  return a < b;
}

export function daysBetween(a: string, b: string): number {
  const ms = fromIsoDate(b).getTime() - fromIsoDate(a).getTime();
  return Math.round(ms / 86_400_000);
}
