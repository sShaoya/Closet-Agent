import { describe, expect, it } from "vitest";
import { missingForOutfit } from "@/lib/outfitRules";

const of = (...categories: string[]) => categories.map((category) => ({ category }));

describe("missingForOutfit", () => {
  it("accepts a top, a bottom and shoes", () => {
    expect(missingForOutfit(of("upper_body", "lower_body", "shoes"))).toEqual([]);
  });

  it("accepts a dress and shoes", () => {
    expect(missingForOutfit(of("dress", "shoes"))).toEqual([]);
  });

  it("ignores extras like accessories", () => {
    expect(missingForOutfit(of("upper_body", "lower_body", "shoes", "accessories"))).toEqual([]);
  });

  it("names shoes when they are missing", () => {
    expect(missingForOutfit(of("upper_body", "lower_body"))).toEqual(["shoes"]);
    expect(missingForOutfit(of("dress"))).toEqual(["shoes"]);
  });

  it("names the bottom when there is only a top", () => {
    expect(missingForOutfit(of("upper_body"))).toEqual(["bottom", "shoes"]);
  });

  it("names the top when there is only a bottom", () => {
    expect(missingForOutfit(of("lower_body", "shoes"))).toEqual(["top"]);
  });

  it("names both choices when there is no top, bottom or dress", () => {
    expect(missingForOutfit([])).toEqual(["top and bottom, or a dress", "shoes"]);
    expect(missingForOutfit(of("accessories"))).toEqual(["top and bottom, or a dress", "shoes"]);
  });
});
