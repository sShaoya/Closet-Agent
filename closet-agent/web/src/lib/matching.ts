// Which wardrobe items to show Claude when matching one worn piece of an outfit photo.
import type { Item } from "@/lib/types";

export const MAX_CANDIDATES = 16; // wardrobe photos compared per worn item

/** Wardrobe items worth comparing: same subcategory (else same category), similar colours first. */
export function candidatesFor(worn: { type: string; colors: string[] }, wardrobe: Item[]): Item[] {
  const [cat, sub = cat] = worn.type.split("/");
  let pool = wardrobe.filter((i) => i.category === cat && i.subcategory === sub);
  if (pool.length === 0) pool = wardrobe.filter((i) => i.category === cat);
  const score = (i: Item) =>
    (i.tags.colors[0] === worn.colors[0] ? 2 : 0) + (i.tags.colors.some((c) => worn.colors.includes(c)) ? 1 : 0);
  return [...pool].sort((a, b) => score(b) - score(a)).slice(0, MAX_CANDIDATES);
}
