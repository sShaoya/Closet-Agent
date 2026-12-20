// The taxonomy (categories, subcategories, colour families, patterns) from one file, taxonomy.json, also read by the
// Python pipeline (pipeline/vocab.py). Edit it there; the app, the tagger and the import all pick up the change.
import data from "@/lib/taxonomy.json";
import type { Taxonomy } from "@/lib/types";

const TAXONOMY: Taxonomy = Object.entries(data.categories).map(([category, subcategories]) => ({ category, subcategories }));

/** Colour families a tag may use, in the file's order (the outfit-photo step's allowed colours). */
export const COLOR_FAMILIES: string[] = Object.keys(data.colors);

/** Categories -> subcategories in the file's order, which is the Wardrobe's tab order. A category without
 * subcategories (dress) lists only itself. Async like the old database version, so callers didn't change. */
export async function taxonomy(): Promise<Taxonomy> {
  return TAXONOMY;
}
