// What the user doesn't want to wear (lib/itemRules.ts): removing the matching items, and the rules as text.
import { describe, expect, it } from "vitest";
import { makeItem } from "./helpers/tempData";
import { andList, orList, removeMatching, rulesText } from "@/lib/itemRules";
import type { ItemRule } from "@/lib/types";

const item = (id: number, subcategory: string, colors: string[], pattern = "solid") =>
  makeItem(id, "any", subcategory, { colors, pattern });
const closet = [
  item(1, "jeans", ["blue"]),
  item(2, "jeans", ["black"]),
  item(3, "sneaker", ["black"]),
  item(4, "bags", ["brown", "black"]),
  item(5, "shirts", ["white", "black"], "patterned"),
  item(6, "shirts", ["white"]),
];
const left = (rules: ItemRule[], items = closet) => removeMatching(items, rules).map((i) => i.id);

describe("removeMatching", () => {
  it("keeps everything when there are no rules", () => {
    expect(left([])).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("removes an item when any rule matches, by any of its colours, shoes and bags included", () => {
    expect(left([{ types: ["jeans"] }, { colors: ["black"] }])).toEqual([6]);
  });

  it("needs every part of one rule to match: no black jeans keeps blue jeans and black shoes", () => {
    expect(left([{ types: ["jeans"], colors: ["black"] }])).toEqual([1, 3, 4, 5, 6]);
  });

  it("removes every type in a rule: no blue jacket", () => {
    const jackets = [
      item(1, "jacket", ["blue"]),
      item(2, "down", ["blue"]),
      item(3, "raincoat", ["blue"]),
      item(4, "fleece", ["blue"]),
      item(5, "jacket", ["green"]),
    ];
    expect(left([{ types: ["jacket", "down", "raincoat", "fleece"], colors: ["blue"] }], jackets)).toEqual([5]);
  });

  it("removes by pattern", () => {
    expect(left([{ pattern: "patterned" }])).toEqual([1, 2, 3, 4, 6]);
  });

  it("treats an empty list in a rule as not set", () => {
    expect(left([{ types: [], colors: ["black"] }])).toEqual([1, 6]);
  });
});

describe("rulesText", () => {
  it.each<[ItemRule[], string]>([
    [[], ""],
    [[{ types: ["jeans"] }, { colors: ["black"] }], "No jeans, no black."],
    [[{ types: ["jeans"], colors: ["black"] }], "No black jeans."],
    [[{ types: ["jacket", "down", "raincoat", "fleece"], colors: ["blue"] }], "No blue jacket, down, raincoat or fleece."],
    [[{ types: ["dress_shoes"], colors: ["black", "white"] }], "No black or white dress shoes."],
    [[{ pattern: "patterned" }], "No patterned clothes."],
    [[{ pattern: "patterned", types: ["shirts"] }], "No patterned shirts."],
  ])("%j -> %s", (rules, text) => {
    expect(rulesText(rules)).toBe(text);
  });
});

describe("orList and andList", () => {
  it("join words as in a sentence", () => {
    expect(orList(["jacket", "down", "fleece"])).toBe("jacket, down or fleece");
    expect(andList(["white shirt", "blue jeans", "boots"])).toBe("white shirt, blue jeans and boots");
    expect(andList(["white shirt"])).toBe("white shirt");
  });
});
