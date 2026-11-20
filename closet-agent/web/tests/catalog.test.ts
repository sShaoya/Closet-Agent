import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadCatalog, pickerItems, resetCatalogCache } from "@/lib/catalog";
import type { ItemSummary } from "@/lib/types";

const item = (id: number, category: string, subcategory: string): ItemSummary => ({
  id,
  itemType: "",
  category,
  subcategory,
  photoUrl: "",
});
const catalog = { categories: [{ category: "shoes", subcategories: ["shoes"] }], items: [item(1, "shoes", "shoes")] };

describe("loadCatalog", () => {
  beforeEach(() => resetCatalogCache());

  it("fetches once and returns the same promise after that", async () => {
    const fetchFn = vi.fn(async () => Response.json(catalog));
    const first = loadCatalog(fetchFn);
    expect(loadCatalog(fetchFn)).toBe(first);
    expect(await first).toEqual({ catalog });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("turns a failure into { error } and retries only after a pause", async () => {
    let t = 0;
    const now = () => t;
    const failing = vi.fn(async () => new Response("down", { status: 500 }));
    const result = await loadCatalog(failing, now);
    expect(result).toHaveProperty("error");
    expect(loadCatalog(failing, now)).toBeInstanceOf(Promise);
    expect(failing).toHaveBeenCalledTimes(1); // right after the failure: same result, no new request

    t = 10_000;
    const ok = vi.fn(async () => Response.json(catalog));
    expect(await loadCatalog(ok, now)).toEqual({ catalog });
    expect(ok).toHaveBeenCalledTimes(1);
  });
});

describe("pickerItems", () => {
  const items = [
    item(1, "upper_body", "coat"),
    item(2, "upper_body", "coat"),
    item(3, "upper_body", "blazer"),
    item(4, "shoes", "shoes"),
  ];
  it("filters by category and subcategory and lists suggestions first", () => {
    const r = pickerItems(items, [item(2, "upper_body", "coat"), item(4, "shoes", "shoes")], "upper_body", "coat", true);
    expect(r.suggestions.map((i) => i.id)).toEqual([2]);
    expect(r.rest.map((i) => i.id)).toEqual([1]);
    expect(r.total).toBe(2);
  });
  it("shows the whole category for 'All' or a category without subcategories", () => {
    expect(pickerItems(items, [], "upper_body", null, true).total).toBe(3);
    expect(pickerItems(items, [], "shoes", "anything", false).total).toBe(1);
  });
});
