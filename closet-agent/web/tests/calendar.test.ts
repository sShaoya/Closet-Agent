import { describe, expect, it } from "vitest";
import { monthGrid, monthLabel, monthRange, outfitsByDay, parseDay, parseMonth, openDay, shiftMonth } from "@/lib/calendar";
import type { OutfitWithItems } from "@/lib/types";

const outfit = (id: number, wornOn: string): OutfitWithItems => ({
  id,
  wornOn,
  photoPath: "",
  collagePath: null,
  tags: null,
  itemIds: [],
});

describe("parseMonth / parseDay", () => {
  it("accepts YYYY-MM, else uses the current month", () => {
    const now = new Date(2026, 10, 17);
    expect(parseMonth("2026-02", now)).toBe("2026-02");
    expect(parseMonth(undefined, now)).toBe("2026-11");
    expect(parseMonth("2026-13", now)).toBe("2026-11");
    expect(parseMonth("26-1", now)).toBe("2026-11");
  });
  it("accepts a day only inside the month", () => {
    expect(parseDay("2026-11-14", "2026-11")).toBe("2026-11-14");
    expect(parseDay("2026-10-14", "2026-11")).toBeUndefined();
    expect(parseDay("2026-11-1", "2026-11")).toBeUndefined();
    expect(parseDay(undefined, "2026-11")).toBeUndefined();
  });
});

describe("shiftMonth / monthLabel / monthRange", () => {
  it("moves across year boundaries", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-11", 0)).toBe("2026-11");
  });
  it("labels and bounds a month (leap years included)", () => {
    expect(monthLabel("2026-11")).toBe("November 2026");
    expect(monthRange("2026-11")).toEqual({ first: "2026-11-01", last: "2026-11-30" });
    expect(monthRange("2028-02").last).toBe("2028-02-29");
    expect(monthRange("2026-02").last).toBe("2026-02-28");
  });
});

describe("monthGrid", () => {
  it("starts on Monday and fills whole weeks", () => {
    const weeks = monthGrid("2026-11"); // Nov 1 2026 is a Sunday
    expect(weeks).toHaveLength(6);
    expect(weeks[0][0]).toEqual({ date: "2026-10-26", day: 26, isInMonth: false });
    expect(weeks[0][6]).toEqual({ date: "2026-11-01", day: 1, isInMonth: true });
    expect(weeks.at(-1)!.at(-1)).toEqual({ date: "2026-12-06", day: 6, isInMonth: false });
    expect(weeks.flat().filter((d) => d.isInMonth)).toHaveLength(30);
  });
  it("needs no padding when the 1st is a Monday", () => {
    const weeks = monthGrid("2026-06"); // Jun 1 2026 is a Monday
    expect(weeks[0][0]).toEqual({ date: "2026-06-01", day: 1, isInMonth: true });
    expect(weeks).toHaveLength(5);
  });
  it("can be exactly 4 weeks", () => {
    expect(monthGrid("2027-02")).toHaveLength(4); // Feb 1 2027 is a Monday, 28 days
  });
});

describe("outfitsByDay / openDay", () => {
  const byDay = outfitsByDay([outfit(1, "2026-11-03"), outfit(2, "2026-11-14"), outfit(3, "2026-11-14")]);
  it("groups outfits by day in order", () => {
    expect(byDay.get("2026-11-14")!.map((o) => o.id)).toEqual([2, 3]);
    expect(byDay.size).toBe(2);
  });
  it("opens only a day that has outfits, and only when asked", () => {
    expect(openDay("2026-11-14", byDay)).toBe("2026-11-14");
    expect(openDay("2026-11-20", byDay)).toBeUndefined();
    expect(openDay(undefined, byDay)).toBeUndefined();
  });
});
