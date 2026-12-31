// The taxonomy (categories, subcategories, colour families, patterns) and the rules Claude follows, from one file,
// taxonomy.json, also read by the Python pipeline (pipeline/vocab.py). Edit it there; the app, the tagger and the
// import all pick up the change.
import data from "@/lib/taxonomy.json";
import type { Taxonomy } from "@/lib/types";

const TAXONOMY: Taxonomy = Object.entries(data.categories).map(([category, subcategories]) => ({ category, subcategories }));

/** Every subcategory, in the file's order (what a "don't want" rule may name). */
export const SUBCATEGORIES: string[] = TAXONOMY.flatMap((t) => t.subcategories);

/** "solid" and "patterned". */
export const PATTERNS: string[] = Object.keys(data.patterns);

/** Colour families a tag may use, in the file's order (the outfit-photo step's allowed colours). */
export const COLOR_FAMILIES: string[] = Object.keys(data.colors);

/** Each colour family's meaning, the shades it covers ("blue" -> "navy, blue, light blue, denim"). */
export const COLOR_SHADES: Record<string, string> = data.colors;

/** The step-by-step subcategory rules, the same text the wardrobe tagger (pipeline/tagger.py) sends. */
export const SUBCATEGORY_RULES: string = data.rules.subcategories;

/** The colour rule (main family first, ...), the same text the wardrobe tagger sends. */
export const COLOR_RULE: string = data.rules.colors;

/** Categories -> subcategories in the file's order, which is the Wardrobe's tab order. A category without
 * subcategories (dress) lists only itself. Async like the old database version, so callers didn't change. */
export async function taxonomy(): Promise<Taxonomy> {
  return TAXONOMY;
}
