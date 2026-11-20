import { describe, expect, it } from "vitest";
import { collageLayout, sortForCollage } from "@/lib/collage";
import { makeItem } from "./helpers/tempData";

describe("collageLayout", () => {
  for (const [aspect, n] of [
    [0.75, 1],
    [0.75, 4],
    [0.5, 6],
    [1.2, 3],
  ] as const) {
    it(`fits the canvas and keeps photo and grid the same height (aspect ${aspect}, ${n} items)`, () => {
      const L = collageLayout(aspect, n);
      expect(L.width).toBeLessThanOrEqual(1200);
      expect(L.height).toBeLessThanOrEqual(1500);
      expect(L.cols * L.rows).toBeGreaterThanOrEqual(n);
      expect(L.cell * L.rows).toBeLessThanOrEqual(L.photoH);
      expect(L.photoH - L.cell * L.rows).toBeLessThan(L.rows); // rows fill the height (up to rounding)
    });
  }
  it("uses one column for few items next to a tall photo", () => {
    expect(collageLayout(0.75, 2).cols).toBe(1);
  });
  it("uses more columns when there are many items", () => {
    expect(collageLayout(0.75, 6).cols).toBeGreaterThan(1);
  });
});

describe("sortForCollage", () => {
  it("orders clothes, then accessories, then shoes; unknown categories before shoes", () => {
    const items = [
      makeItem(1, "shoes", "shoes"),
      makeItem(2, "accessories", "bags"),
      makeItem(3, "lower_body", "jeans"),
      makeItem(4, "upper_body", "coat"),
      makeItem(5, "other", "x"),
    ];
    expect(sortForCollage(items).map((i) => i.id)).toEqual([4, 3, 2, 5, 1]);
    expect(items[0].id).toBe(1); // input unchanged
  });
});
