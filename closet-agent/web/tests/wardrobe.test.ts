import { describe, expect, it } from "vitest";
import { groupItems, isFlatCategory, itemSummary, photoUrl, photoVersion, pickCovers, taxonomyFrom, wardrobeTypes } from "@/lib/wardrobe";
import { makeItem } from "./helpers/tempData";

describe("taxonomyFrom", () => {
  // Rows as listFolders() returns them: one per (folder category, folder subcategory) with imported items.
  const rows = [
    { category: "zzz", subcategory: "zzz" },
    { category: "accessories", subcategory: "bags" },
    { category: "upper_body", subcategory: "coat" },
    { category: "shoes", subcategory: "shoes" },
    { category: "lower_body", subcategory: "jeans" },
    { category: "upper_body", subcategory: "blazer" },
  ];
  it("lists categories in CATEGORY_ORDER, unknown categories last, subcategories sorted (same as the old folder scan)", () => {
    expect(taxonomyFrom(rows)).toEqual([
      { category: "upper_body", subcategories: ["blazer", "coat"] },
      { category: "lower_body", subcategories: ["jeans"] },
      { category: "shoes", subcategories: ["shoes"] }, // no subfolders: itself
      { category: "accessories", subcategories: ["bags"] },
      { category: "zzz", subcategories: ["zzz"] },
    ]);
  });
  it("leaves out a folder with no imported items", () => {
    expect(taxonomyFrom([{ category: "shoes", subcategory: "shoes" }])).toEqual([
      { category: "shoes", subcategories: ["shoes"] },
    ]);
  });
  it("is empty when nothing is imported", () => {
    expect(taxonomyFrom([])).toEqual([]);
  });
});

describe("wardrobeTypes", () => {
  it("names subcategories as category/subcategory, flat categories alone", () => {
    expect(
      wardrobeTypes([
        { category: "upper_body", subcategories: ["coat"] },
        { category: "shoes", subcategories: ["shoes"] },
      ]),
    ).toEqual(["upper_body/coat", "shoes"]);
  });
});

describe("groupItems", () => {
  const tax = [
    { category: "upper_body", subcategories: ["blazer", "coat"] },
    { category: "shoes", subcategories: ["shoes"] },
  ];
  it("groups by category and subcategory in taxonomy order, with counts", () => {
    const items = [
      makeItem(1, "shoes", "shoes"),
      makeItem(2, "upper_body", "coat"),
      makeItem(3, "upper_body", "blazer"),
      makeItem(4, "upper_body", "coat"),
    ];
    const groups = groupItems(items, tax);
    expect(groups.map((g) => [g.category, g.count])).toEqual([
      ["upper_body", 3],
      ["shoes", 1],
    ]);
    expect(groups[0].subcategories.map((s) => [s.subcategory, s.items.map((i) => i.id)])).toEqual([
      ["blazer", [3]],
      ["coat", [2, 4]],
    ]);
  });
  it("puts items outside the taxonomy last", () => {
    const groups = groupItems([makeItem(1, "mystery", "x"), makeItem(2, "shoes", "shoes")], tax);
    expect(groups.map((g) => g.category)).toEqual(["shoes", "mystery"]);
  });
  it("returns nothing for no items", () => {
    expect(groupItems([], tax)).toEqual([]);
  });
});

describe("isFlatCategory", () => {
  const tax = [
    { category: "shoes", subcategories: ["shoes"] },
    { category: "accessories", subcategories: ["bags", "hats"] },
  ];
  const group = (category: string, subcategory: string) => ({
    category,
    count: 1,
    subcategories: [{ subcategory, items: [makeItem(1, category, subcategory)] }],
  });
  it("is flat when the folder has no subfolders", () => {
    expect(isFlatCategory(group("shoes", "shoes"), tax)).toBe(true);
  });
  it("is not flat when the folder has subfolders, even if all items are in one", () => {
    expect(isFlatCategory(group("accessories", "bags"), tax)).toBe(false);
  });
  it("falls back to the items for a category with no folder", () => {
    expect(isFlatCategory(group("mystery", "mystery"), tax)).toBe(true);
    expect(isFlatCategory(group("mystery", "x"), tax)).toBe(false);
  });
});

describe("pickCovers", () => {
  it("picks one item per subcategory using the random source", () => {
    const group = {
      category: "upper_body",
      count: 3,
      subcategories: [{ subcategory: "coat", items: [makeItem(1, "upper_body", "coat"), makeItem(2, "upper_body", "coat")] }],
    };
    expect(pickCovers(group, () => 0).coat.id).toBe(1);
    expect(pickCovers(group, () => 0.99).coat.id).toBe(2);
  });
});

describe("photoUrl / itemSummary", () => {
  it("puts the first 16 characters of the photo's checksum in the URL, so a new photo gets a new address", () => {
    const item = { ...makeItem(138, "upper_body", "coat"), checksum: "7b02".padEnd(64, "a") };
    expect(photoVersion(item)).toBe("7b02aaaaaaaaaaaa");
    expect(photoUrl(item)).toBe("/api/photos/138?w=480&v=7b02aaaaaaaaaaaa");
    expect(photoVersion(makeItem(7, "shoes", "shoes"))).toBeNull(); // no checksum yet: today's address
  });
  it("leaves the version out of the summary: chat cards are saved on the phone and would keep a year-long copy", () => {
    const item = { ...makeItem(138, "upper_body", "coat"), checksum: "7b02".padEnd(64, "a") };
    expect(itemSummary(item).photoUrl).toBe("/api/photos/138?w=320"); // kept 1 day, as before
  });

  it("builds the resized photo URL and the browser summary", () => {
    const item = makeItem(7, "shoes", "shoes", { item_type: "white sneakers" });
    expect(photoUrl(item)).toBe("/api/photos/7?w=480");
    expect(photoUrl(item, 160)).toBe("/api/photos/7?w=160");
    expect(itemSummary(item)).toEqual({
      id: 7,
      itemType: "white sneakers",
      category: "shoes",
      subcategory: "shoes",
      photoUrl: "/api/photos/7?w=320",
    });
  });
});
