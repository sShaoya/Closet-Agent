// Dates as YYYY-MM-DD strings in local time (how outfits are stored). Safe on the server and in the browser.
import type { Period } from "@/lib/types";

/** A date as YYYY-MM-DD, in local time. */
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Today in the user's time zone, as YYYY-MM-DD. */
export function localDate(now: Date = new Date()): string {
  return ymd(now);
}

/** First day of the current calendar period, as YYYY-MM-DD: this week (from Monday), this month (from the 1st)
 * or this year (from Jan 1). Call at request time. */
export function periodStart(period: Period, now: Date = new Date()): string {
  const d = new Date(now);
  if (period === "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // back to Monday
  if (period === "month") d.setDate(1);
  if (period === "year") d.setMonth(0, 1);
  return ymd(d);
}

/** "Nov 14" (or "Nov 14, 2025" if not this year) for a YYYY-MM-DD date. */
export function shortDate(date: string, now: Date = new Date()): string {
  const [y, m, d] = date.split("-").map(Number);
  const isThisYear = y === now.getFullYear();
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(isThisYear ? {} : { year: "numeric" }),
  });
}
