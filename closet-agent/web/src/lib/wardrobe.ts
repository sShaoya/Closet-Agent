// The wardrobe's shape (the taxonomy itself is in lib/vocab.ts): grouping and
// display helpers.
import type { CategoryGroup, Item, ItemSummary, Taxonomy } from "@/lib/types";

/** "category/subcategory" names Claude may answer with ("dress" alone when a category has no subcategories). */
export function wardrobeTypes(tax: Taxonomy): string[] {
  return tax.flatMap((t) => t.subcategories.map((s) => (s === t.category ? t.category : `${t.category}/${s}`)));
}

/** The taxonomy without the categories and subcategories that have no items yet, so the chat's item picker shows no
 * empty tabs or pills (it did before the taxonomy file, when the list came from the imported items). */
export function usedTaxonomy(tax: Taxonomy, items: Item[]): Taxonomy {
  const used = new Set(items.map((i) => `${i.category}/${i.subcategory}`));
  return tax
    .map((t) => ({ category: t.category, subcategories: t.subcategories.filter((s) => used.has(`${t.category}/${s}`)) }))
    .filter((t) => t.subcategories.length > 0);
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
  // A category's place comes from the taxonomy itself, even if none of its items' subcategories is listed there.
  const catIndex = (c: string) => {
    const i = tax.findIndex((t) => t.category === c);
    return i < 0 ? tax.length : i;
  };
  return groups.sort((a, b) => catIndex(a.category) - catIndex(b.category) || a.category.localeCompare(b.category));
}

/**
 * A category is flat (items shown directly, no tiles) when the taxonomy file lists only itself, e.g. dress.
 * Decided by the file, not by how items are tagged: accessories with only bags still shows a Bags tile.
 * A category the taxonomy file doesn't list (tagged outside it) falls back to its items' subcategories.
 */
export function isFlatCategory(group: CategoryGroup, tax: Taxonomy): boolean {
  const subs = tax.find((t) => t.category === group.category)?.subcategories ?? group.subcategories.map((s) => s.subcategory);
  return subs.length === 1 && subs[0] === group.category;
}

/** One random item per subcategory, used as its cover photo. Call at request time (after `connection()`). */
export function pickCovers(group: CategoryGroup, random: () => number = Math.random): Record<string, Item> {
  return Object.fromEntries(group.subcategories.map((s) => [s.subcategory, s.items[Math.floor(random() * s.items.length)]]));
}

/** Where an item's photo is stored (cloud Storage, or the local data folder): one flat prefix plus the file name.
 * The only place this rule lives; no folder means anything. */
export function wardrobeKey(item: Pick<Item, "name">): string {
  return `wardrobe/${item.name}`;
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
