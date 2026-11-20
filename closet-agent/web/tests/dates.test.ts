import { describe, expect, it } from "vitest";
import { localDate, periodStart, shortDate, ymd } from "@/lib/dates";

const wed = new Date(2026, 10, 18, 15, 30); // Wed Nov 18 2026, local time

describe("ymd / localDate", () => {
  it("formats local dates with zero padding", () => {
    expect(ymd(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(localDate(wed)).toBe("2026-11-18");
  });
});

describe("periodStart", () => {
  it("week starts on Monday", () => {
    expect(periodStart("week", wed)).toBe("2026-11-16");
    expect(periodStart("week", new Date(2026, 10, 16))).toBe("2026-11-16"); // a Monday is its own week start
    expect(periodStart("week", new Date(2026, 10, 22))).toBe("2026-11-16"); // Sunday belongs to the week before
  });
  it("week can start in the previous month", () => {
    expect(periodStart("week", new Date(2026, 11, 2))).toBe("2026-11-30");
  });
  it("month and year start on the 1st", () => {
    expect(periodStart("month", wed)).toBe("2026-11-01");
    expect(periodStart("year", wed)).toBe("2026-01-01");
  });
  it("does not change the date passed in", () => {
    const d = new Date(wed);
    periodStart("year", d);
    expect(d.getTime()).toBe(wed.getTime());
  });
});

describe("shortDate", () => {
  it("omits the year for this year", () => {
    expect(shortDate("2026-11-14", wed)).toBe("Nov 14");
  });
  it("shows the year for other years", () => {
    expect(shortDate("2025-03-02", wed)).toBe("Mar 2, 2025");
  });
});
