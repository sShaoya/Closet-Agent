import { describe, expect, it } from "vitest";
import { candidatesFor, MAX_CANDIDATES } from "@/lib/matching";
import { makeItem } from "./helpers/tempData";

describe("candidatesFor", () => {
  const wardrobe = [
    makeItem(1, "upper_body", "coat", { colors: ["grey"] }),
    makeItem(2, "upper_body", "coat", { colors: ["black"] }),
    makeItem(3, "upper_body", "coat", { colors: ["blue", "black"] }),
    makeItem(4, "upper_body", "blazer", { colors: ["black"] }),
    makeItem(5, "shoes", "shoes", { colors: ["black"] }),
  ];
  it("keeps the same subcategory, matching main colour first, then any shared colour", () => {
    expect(candidatesFor({ type: "upper_body/coat", colors: ["black"] }, wardrobe).map((i) => i.id)).toEqual([2, 3, 1]);
  });
  it("falls back to the whole category when the subcategory is empty", () => {
    expect(candidatesFor({ type: "upper_body/jacket", colors: ["black"] }, wardrobe).map((i) => i.id)).toEqual([2, 4, 3, 1]);
  });
  it("handles categories without subcategories", () => {
    expect(candidatesFor({ type: "shoes", colors: ["white"] }, wardrobe).map((i) => i.id)).toEqual([5]);
  });
  it("returns nothing for an unknown category", () => {
    expect(candidatesFor({ type: "dress", colors: ["red"] }, wardrobe)).toEqual([]);
  });
  it(`returns at most ${MAX_CANDIDATES}`, () => {
    const many = Array.from({ length: 30 }, (_, i) => makeItem(i, "shoes", "shoes"));
    expect(candidatesFor({ type: "shoes", colors: ["black"] }, many)).toHaveLength(MAX_CANDIDATES);
  });
});
