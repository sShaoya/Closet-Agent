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
  it("puts the same subcategory first (main colour match, then any shared colour), then the rest of the category", () => {
    expect(candidatesFor({ type: "upper_body/coat", colors: ["black"] }, wardrobe).map((i) => i.id)).toEqual([2, 3, 1, 4]);
  });
  it("keeps its own subcategory ahead of a better-coloured item of another subcategory", () => {
    const two = [
      makeItem(1, "upper_body", "coat", { colors: ["grey"] }),
      makeItem(2, "upper_body", "blazer", { colors: ["black"] }),
    ];
    expect(candidatesFor({ type: "upper_body/coat", colors: ["black"] }, two).map((i) => i.id)).toEqual([1, 2]);
  });
  it("still reaches boots when they were named dress shoes", () => {
    const shoes = [
      ...[1, 2, 3, 4, 5].map((id) => makeItem(id, "shoes", "boots")),
      ...[6, 7, 8].map((id) => makeItem(id, "shoes", "dress_shoes")),
    ];
    expect(candidatesFor({ type: "shoes/dress_shoes", colors: ["black"] }, shoes).map((i) => i.id)).toEqual([
      6, 7, 8, 1, 2, 3, 4, 5,
    ]);
  });
  it("never takes items of another category", () => {
    const mixed = [makeItem(1, "accessories", "hats"), makeItem(2, "accessories", "bags"), makeItem(3, "shoes", "sneaker")];
    expect(candidatesFor({ type: "shoes/boots", colors: ["black"] }, mixed).map((i) => i.id)).toEqual([3]);
  });
  it("an empty subcategory gives the rest of the category, by colour", () => {
    expect(candidatesFor({ type: "upper_body/jacket", colors: ["black"] }, wardrobe).map((i) => i.id)).toEqual([2, 4, 3, 1]);
  });
  it("handles categories without subcategories", () => {
    expect(candidatesFor({ type: "shoes", colors: ["white"] }, wardrobe).map((i) => i.id)).toEqual([5]);
  });
  it("returns nothing for an unknown category", () => {
    expect(candidatesFor({ type: "dress", colors: ["red"] }, wardrobe)).toEqual([]);
  });
  it("keeps a whole subcategory of 16, black first, and adds nothing from other subcategories", () => {
    const bags = Array.from({ length: 16 }, (_, i) =>
      makeItem(i + 1, "accessories", "bags", { colors: i % 4 === 3 ? ["black"] : ["red"] }),
    );
    const hat = makeItem(99, "accessories", "hats", { colors: ["black"] });
    const ids = candidatesFor({ type: "accessories/bags", colors: ["black"] }, [...bags, hat]).map((i) => i.id);
    expect(ids).toHaveLength(16);
    expect(ids.slice(0, 4)).toEqual([4, 8, 12, 16]);
    expect(ids).not.toContain(99);
  });
  it("fills a small subcategory up to 16 from the rest of the category", () => {
    const bags = [1, 2, 3].map((id) => makeItem(id, "accessories", "bags"));
    const hats = Array.from({ length: 20 }, (_, i) => makeItem(i + 10, "accessories", "hats"));
    const ids = candidatesFor({ type: "accessories/bags", colors: ["black"] }, [...hats, ...bags]).map((i) => i.id);
    expect(ids).toEqual([1, 2, 3, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);
  });
  it("fills a subcategory of 15 with one item of another subcategory", () => {
    const pants = Array.from({ length: 15 }, (_, i) => makeItem(i + 1, "lower_body", "pants"));
    const jeans = [20, 21].map((id) => makeItem(id, "lower_body", "jeans"));
    const ids = candidatesFor({ type: "lower_body/pants", colors: ["black"] }, [...jeans, ...pants]).map((i) => i.id);
    expect(ids).toEqual([...pants.map((i) => i.id), 20]);
  });
  it(`keeps the ${MAX_CANDIDATES} most similar in colour of a very large subcategory`, () => {
    const many = Array.from({ length: 30 }, (_, i) => makeItem(i, "shoes", "shoes", { colors: i >= 26 ? ["black"] : ["red"] }));
    const ids = candidatesFor({ type: "shoes", colors: ["black"] }, many).map((i) => i.id);
    expect(ids).toHaveLength(MAX_CANDIDATES);
    expect(ids.slice(0, 4)).toEqual([26, 27, 28, 29]);
  });
});
