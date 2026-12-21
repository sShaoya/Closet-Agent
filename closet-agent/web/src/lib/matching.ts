// Which wardrobe items to show Claude when matching one worn piece of an outfit photo.
import type { Item } from "@/lib/types";

export const MAX_CANDIDATES = 16; // at most this many of the piece's own subcategory
export const FILL_TO = 12; // a smaller subcategory is filled up to this many from the rest of its category

/** Wardrobe items worth comparing: up to 16 of the piece's subcategory, then the rest of its category until there are 12
 * (so a piece named with the wrong subcategory, boots called dress shoes, can still reach its item); its own
 * subcategory is never cut to make room. Within each part, similar colours first. */
export function candidatesFor(worn: { type: string; colors: string[] }, wardrobe: Item[]): Item[] {
  const [cat, sub = cat] = worn.type.split("/");
  const score = (i: Item) =>
    (i.tags.colors[0] === worn.colors[0] ? 2 : 0) + (i.tags.colors.some((c) => worn.colors.includes(c)) ? 1 : 0);
  const byColour = (items: Item[]) => items.sort((a, b) => score(b) - score(a));
  const inCategory = wardrobe.filter((i) => i.category === cat);
  const same = byColour(inCategory.filter((i) => i.subcategory === sub));
  const rest = byColour(inCategory.filter((i) => i.subcategory !== sub));
  const own = same.slice(0, MAX_CANDIDATES);
  return [...own, ...rest.slice(0, Math.max(0, FILL_TO - own.length))];
}
