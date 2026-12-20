import { describe, expect, it } from "vitest";
import {
  groupItems,
  isFlatCategory,
  itemSummary,
  photoUrl,
  photoVersion,
  pickCovers,
  usedTaxonomy,
  wardrobeKey,
  wardrobeTypes,
} from "@/lib/wardrobe";
import { makeItem } from "./helpers/tempData";

describe("groupItems follows the taxonomy", () => {
  it("orders categories as the taxonomy lists them: Shoes before Dress when the file says so", () => {
    const items = [makeItem(1, "dress", "dress"), makeItem(2, "shoes", "boots")];
    const tax = [
      { category: "shoes", subcategories: ["boots"] },
      { category: "dress", subcategories: ["dress"] },
    ];
    expect(groupItems(items, tax).map((g) => g.category)).toEqual(["shoes", "dress"]);
  });

  it("keeps a listed category in its place even when its items' subcategory isn't listed", () => {
    const items = [makeItem(1, "shoes", "clogs"), makeItem(2, "accessories", "bags")];
    const tax = [
      { category: "shoes", subcategories: ["boots"] },
      { category: "accessories", subcategories: ["bags"] },
    ];
    const groups = groupItems([...items, makeItem(3, "zzz", "zzz")], tax);
    expect(groups.map((g) => g.category)).toEqual(["shoes", "accessories", "zzz"]); // unlisted category last
  });

  it("makes no group (no tile) for a subcategory with no items", () => {
    const tax = [{ category: "upper_body", subcategories: ["coat", "vest"] }];
    const [upper] = groupItems([makeItem(1, "upper_body", "coat")], tax);
    expect(upper.subcategories.map((s) => s.subcategory)).toEqual(["coat"]);
  });
});

describe("wardrobeKey", () => {
  it("puts an item's photo at the flat prefix plus its file name: no folders", () => {
    expect(wardrobeKey({ ...makeItem(138, "upper_body", "coat"), name: "9A1A.png" })).toBe("wardrobe/9A1A.png");
  });
});

describe("usedTaxonomy", () => {
  it("keeps only categories and subcategories that have items, in the taxonomy's order (the chat's item picker)", () => {
    const tax = [
      { category: "upper_body", subcategories: ["coat", "vest"] },
      { category: "dress", subcategories: ["dress"] },
      { category: "shoes", subcategories: ["boots"] },
    ];
    const items = [makeItem(1, "shoes", "boots"), makeItem(2, "upper_body", "coat")];
    expect(usedTaxonomy(tax, items)).toEqual([
      { category: "upper_body", subcategories: ["coat"] },
      { category: "shoes", subcategories: ["boots"] },
    ]);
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
