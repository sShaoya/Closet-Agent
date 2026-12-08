import { describe, expect, it } from "vitest";
import { mostWorn, spreadLeastWorn, wearRows } from "@/lib/stats";
import type { WearRow } from "@/lib/types";
import { makeItem } from "./helpers/tempData";

const row = (id: number, category: string, count: number, lastWorn: string | null = null): WearRow => ({
  item: makeItem(id, category, category),
  count,
  lastWorn,
});

describe("wearRows", () => {
  it("combines the period's count with the all-time last worn day", () => {
    const items = [makeItem(1, "shoes", "shoes"), makeItem(2, "shoes", "shoes")];
    const rows = wearRows(
      items,
      new Map([[1, { count: 2, lastWorn: "2026-11-10" }]]),
      new Map([
        [1, { count: 5, lastWorn: "2026-11-10" }],
        [2, { count: 1, lastWorn: "2026-01-01" }],
      ]),
    );
    expect(rows.map((r) => [r.item.id, r.count, r.lastWorn])).toEqual([
      [1, 2, "2026-11-10"],
      [2, 0, "2026-01-01"],
    ]);
  });
});

describe("mostWorn", () => {
  it("sorts by count, then most recent, skips unworn, keeps n", () => {
    const rows = [row(1, "a", 1, "2026-11-01"), row(2, "a", 3, "2026-11-02"), row(3, "a", 1, "2026-11-05"), row(4, "a", 0)];
    expect(mostWorn(rows, 2).map((r) => r.item.id)).toEqual([2, 3]);
    expect(mostWorn(rows, 10).map((r) => r.item.id)).toEqual([2, 3, 1]);
  });
  it("is empty when nothing was worn in the period", () => {
    expect(mostWorn([row(1, "a", 0, "2025-12-31"), row(2, "b", 0)], 5)).toEqual([]);
  });
});

describe("spreadLeastWorn", () => {
  const order = ["upper_body", "lower_body", "shoes"];
  it("takes one per category in turn among equal counts", () => {
    const rows = [
      row(1, "upper_body", 0),
      row(2, "upper_body", 0),
      row(3, "upper_body", 0),
      row(4, "shoes", 0),
      row(5, "lower_body", 0),
    ];
    expect(spreadLeastWorn(rows, 4, order).map((r) => r.item.id)).toEqual([1, 5, 4, 2]);
  });
  it("prefers the longest-unworn item within a category (never worn first)", () => {
    const rows = [row(1, "shoes", 0, "2026-10-01"), row(2, "shoes", 0, null), row(3, "shoes", 0, "2026-01-01")];
    expect(spreadLeastWorn(rows, 3, order).map((r) => r.item.id)).toEqual([2, 3, 1]);
  });
  it("moves on to the next count only when needed", () => {
    const rows = [row(1, "shoes", 2), row(2, "shoes", 0), row(3, "upper_body", 1)];
    expect(spreadLeastWorn(rows, 2, order).map((r) => r.item.id)).toEqual([2, 3]);
  });
  it("puts categories outside the order last", () => {
    const rows = [row(1, "zzz", 0), row(2, "shoes", 0)];
    expect(spreadLeastWorn(rows, 2, order).map((r) => r.item.id)).toEqual([2, 1]);
  });
});
