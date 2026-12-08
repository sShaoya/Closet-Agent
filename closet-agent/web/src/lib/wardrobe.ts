// The wardrobe's shape: categories and subcategories (from the folder tree), grouping and display helpers.
import fs from "node:fs";
import path from "node:path";
import { WARDROBE_DIR } from "@/lib/paths";
import type { CategoryGroup, Item, ItemSummary, Taxonomy } from "@/lib/types";

// Display order of categories; folders not listed here come after, alphabetically.
export const CATEGORY_ORDER = ["upper_body", "lower_body", "dress", "shoes", "accessories"];

// Colour families used in tags: same list as pipeline/vocab.py.
export const COLOR_FAMILIES = [
  "black",
  "white",
  "grey",
  "brown",
  "blue",
  "green",
  "red",
  "pink",
  "purple",
  "yellow",
  "orange",
  "metallic",
  "multicolor",
];

/** Categories -> subcategories from the folder tree (same rule as pipeline/vocab.py), in CATEGORY_ORDER. */
export function taxonomy(root: string = WARDROBE_DIR): Taxonomy {
  const dirs = (p: string) =>
    fs
      .readdirSync(p, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
  const rank = (c: string) => (CATEGORY_ORDER.includes(c) ? CATEGORY_ORDER.indexOf(c) : CATEGORY_ORDER.length);
  const categories = dirs(root).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return categories.map((category) => {
    const subs = dirs(path.join(root, category));
    return { category, subcategories: subs.length ? subs : [category] };
  });
}

/** "category/subcategory" names Claude may answer with ("shoes" alone when a category has no subfolders). */
export function wardrobeTypes(tax: Taxonomy): string[] {
  return tax.flatMap((t) => t.subcategories.map((s) => (s === t.category ? t.category : `${t.category}/${s}`)));
}

/** Group items by category -> subcategory, in `tax` order (unknown ones last). */
export function groupItems(items: Item[], tax: Taxonomy = taxonomy()): CategoryGroup[] {
  const order = new Map<string, number>();
  tax.forEach(({ category, subcategories }) => subcategories.forEach((s) => order.set(`${category}/${s}`, order.size)));
  const rank = (c: string, s: string) => order.get(`${c}/${s}`) ?? 1e6;

  const byCat = new Map<string, Map<string, Item[]>>();
  for (const it of items) {
    const subs = byCat.get(it.category) ?? new Map<string, Item[]>();
    subs.set(it.subcategory, [...(subs.get(it.subcategory) ?? []), it]);
    byCat.set(it.category, subs);
  }
  const groups = [...byCat].map(([category, subs]) => ({
    category,
    count: [...subs.values()].reduce((n, xs) => n + xs.length, 0),
    subcategories: [...subs]
      .sort(([a], [b]) => rank(category, a) - rank(category, b))
      .map(([subcategory, xs]) => ({ subcategory, items: xs })),
  }));
  const catRank = (g: CategoryGroup) => Math.min(...g.subcategories.map((s) => rank(g.category, s.subcategory)));
  return groups.sort((a, b) => catRank(a) - catRank(b));
}

/**
 * A category is flat (items shown directly, no tiles) when its folder has no subfolders, e.g. shoes.
 * Decided by the folders, not by the items: accessories with only bags still shows a Bags tile.
 * A category with no folder (tagged outside the taxonomy) falls back to its items' subcategories.
 */
export function isFlatCategory(group: CategoryGroup, tax: Taxonomy = taxonomy()): boolean {
  const subs = tax.find((t) => t.category === group.category)?.subcategories ?? group.subcategories.map((s) => s.subcategory);
  return subs.length === 1 && subs[0] === group.category;
}

/** One random item per subcategory, used as its cover photo. Call at request time (after `connection()`). */
export function pickCovers(group: CategoryGroup, random: () => number = Math.random): Record<string, Item> {
  return Object.fromEntries(group.subcategories.map((s) => [s.subcategory, s.items[Math.floor(random() * s.items.length)]]));
}

/** URL the browser uses for an item's photo, resized to `width` px (served by /api/photos). */
export function photoUrl(item: Item, width = 480): string {
  return `/api/photos/${item.id}?w=${width}`;
}

export function itemSummary(item: Item): ItemSummary {
  return {
    id: item.id,
    itemType: item.tags.item_type,
    category: item.category,
    subcategory: item.subcategory,
    photoUrl: photoUrl(item, 320),
  };
}
