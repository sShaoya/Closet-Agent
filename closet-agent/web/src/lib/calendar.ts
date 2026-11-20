// The month grid of the outfit calendar. Months are "YYYY-MM", days "YYYY-MM-DD" (local time, like worn_on).
import { ymd } from "@/lib/dates";
import type { CalendarDay, OutfitWithItems } from "@/lib/types";

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The month in `param` if it's a valid "YYYY-MM", else the month of `now`. */
export function parseMonth(param: string | undefined, now: Date = new Date()): string {
  return param && MONTH.test(param) ? param : ymd(now).slice(0, 7);
}

/** `day` if it's a valid "YYYY-MM-DD" inside `month`, else undefined. */
export function parseDay(param: string | undefined, month: string): string | undefined {
  return param && DAY.test(param) && param.startsWith(`${month}-`) ? param : undefined;
}

/** The month `delta` months after `month` (negative = before). */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  return ymd(new Date(y, m - 1 + delta, 1)).slice(0, 7);
}

/** "November 2026" */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

/** First and last day of `month`, as YYYY-MM-DD. */
export function monthRange(month: string): { first: string; last: string } {
  const [y, m] = month.split("-").map(Number);
  return { first: `${month}-01`, last: ymd(new Date(y, m, 0)) };
}

/** Weeks (Monday first) covering `month`; days from the neighbouring months fill the first and last week. */
export function monthGrid(month: string): CalendarDay[][] {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7; // days before the 1st, back to Monday
  const daysInMonth = new Date(y, m, 0).getDate();
  const weeks = Math.ceil((lead + daysInMonth) / 7);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = new Date(y, m - 1, 1 - lead + w * 7 + d);
      return { date: ymd(date), day: date.getDate(), isInMonth: date.getMonth() === m - 1 };
    }),
  );
}

/** Outfits by the day they were worn. */
export function outfitsByDay(outfits: OutfitWithItems[]): Map<string, OutfitWithItems[]> {
  const byDay = new Map<string, OutfitWithItems[]>();
  for (const o of outfits) byDay.set(o.wornOn, [...(byDay.get(o.wornOn) ?? []), o]);
  return byDay;
}

/** The day whose outfits to show in the modal: the day asked for, only if it has outfits. */
export function openDay(asked: string | undefined, byDay: Map<string, OutfitWithItems[]>): string | undefined {
  return asked && byDay.has(asked) ? asked : undefined;
}
