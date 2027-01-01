// The e2e fake data has dates relative to today. The Stats tests (e2e/stats.spec.ts) need these facts on every day,
// also in the first days of a year, when "this week" can start in December (they failed on Jan 1 2027).
import { afterEach, describe, expect, it, vi } from "vitest";
import { periodStart } from "@/lib/dates";

afterEach(() => vi.useRealTimers());

/** Every day from Dec 29 to Jan 8, for 11 new years: Jan 1 falls on each day of the week. */
const days = Array.from({ length: 11 }, (_, y) =>
  Array.from({ length: 11 }, (_, d) => new Date(2026 + y, 11, 29 + d, 12)),
).flat();

describe("e2e fake data around the new year", () => {
  it("has more than 5 clothes not worn this week, and the blazer is one of them", async () => {
    const wrong: string[] = [];
    for (const day of days) {
      vi.setSystemTime(day);
      vi.resetModules(); // the dates are set when the file loads
      const { ITEMS, TODAY, expectedStats } = await import("../e2e/fixtures.mts");
      const { counts } = expectedStats(periodStart("week"));
      const notWorn = ITEMS.length - counts.size;
      if (notWorn <= 5 || counts.has("navy blazer"))
        wrong.push(`${TODAY}: ${notWorn} not worn, blazer ${counts.get("navy blazer") ?? 0}×`);
    }
    expect(wrong).toEqual([]);
  });
});
