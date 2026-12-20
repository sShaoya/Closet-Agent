// The wardrobe's shape: categories and subcategories (the photo folders items were imported from), grouping and
// display helpers.
import { listFolders } from "@/lib/db/items";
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

/** Categories -> subcategories from the imported items' folders, in CATEGORY_ORDER (unknown categories last),
 * subcategories sorted. A flat folder (no subfolders, e.g. dress) has itself as its only subcategory. */
export function taxonomyFrom(folders: { category: string; subcategory: string }[]): Taxonomy {
  const subsByCat = new Map<string, Set<string>>();
  for (const f of folders) subsByCat.set(f.category, (subsByCat.get(f.category) ?? new Set()).add(f.subcategory));
  const rank = (c: string) => (CATEGORY_ORDER.includes(c) ? CATEGORY_ORDER.indexOf(c) : CATEGORY_ORDER.length);
  return [...subsByCat]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([category, subs]) => ({ category, subcategories: [...subs].sort() }));
}

/** The wardrobe's categories, from the database (the cloud has no photo folders). */
export async function taxonomy(): Promise<Taxonomy> {
  return taxonomyFrom(await listFolders());
}

/** "category/subcategory" names Claude may answer with ("dress" alone when a category has no subfolders). */
export function wardrobeTypes(tax: Taxonomy): string[] {
  return tax.flatMap((t) => t.subcategories.map((s) => (s === t.category ? t.category : `${t.category}/${s}`)));
}

/** Group items by category -> subcategory, in `tax` order (unknown ones last). */
export function groupItems(items: Item[], tax: Taxonomy): CategoryGroup[] {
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
 * Decided by the folders, not by how items are tagged: accessories with only bags still shows a Bags tile.
 * A category with no folder (tagged outside the taxonomy) falls back to its items' subcategories.
 */
export function isFlatCategory(group: CategoryGroup, tax: Taxonomy): boolean {
  const subs = tax.find((t) => t.category === group.category)?.subcategories ?? group.subcategories.map((s) => s.subcategory);
  return subs.length === 1 && subs[0] === group.category;
}

/** One random item per subcategory, used as its cover photo. Call at request time (after `connection()`). */
export function pickCovers(group: CategoryGroup, random: () => number = Math.random): Record<string, Item> {
  return Object.fromEntries(group.subcategories.map((s) => [s.subcategory, s.items[Math.floor(random() * s.items.length)]]));
}

/** The photo's version: the first 16 characters of its checksum (null before the import recorded one). A replaced
 * photo gets a new version, so its URL and its cached copies get new names and no old copy is ever served. */
export function photoVersion(item: Item): string | null {
  return item.checksum ? item.checksum.slice(0, 16) : null;
}

/** URL the browser uses for an item's photo, resized to `width` px (served by /api/photos). With the version, the
 * browser may keep it a year (pages built fresh by the server: Wardrobe, Stats); without it, 1 day. */
export function photoUrl(item: Item, width = 480, isVersioned = true): string {
  const v = isVersioned ? photoVersion(item) : null;
  return `/api/photos/${item.id}?w=${width}` + (v ? `&v=${v}` : "");
}

export function itemSummary(item: Item): ItemSummary {
  return {
    id: item.id,
    itemType: item.tags.item_type,
    category: item.category,
    subcategory: item.subcategory,
    // No version: summaries end up in chat cards saved on the phone, which would keep showing a replaced photo for a
    // year. Without it the phone keeps the photo 1 day, then gets the current one (rare enough to accept).
    photoUrl: photoUrl(item, 320, false),
  };
}
