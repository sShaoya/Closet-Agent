// The tag vocabulary: the allowed values of colours, pattern and warmth in item tags.
// A copy of pipeline/vocab.py (which the tagger uses); tests/vocab.test.ts fails if the two drift apart.
// Categories and subcategories are not here: they come from the folder tree (taxonomy() in lib/wardrobe.ts).

/** Broad colour families: shade differences (navy vs light blue) all count as the same family. */
export const COLOR_FAMILIES = {
  black: "black, charcoal-black",
  white: "white, off-white, cream, ivory",
  grey: "light grey to charcoal",
  brown: "brown, beige, camel, tan, khaki",
  blue: "navy, blue, light blue, denim",
  green: "green, olive, mint",
  red: "red, burgundy, wine",
  pink: "pink, rose, blush",
  purple: "purple, lilac, lavender",
  yellow: "yellow, mustard",
  orange: "orange, rust",
  metallic: "silver, gold",
  multicolor: "several colours, none dominant",
} as const;
export type Color = keyof typeof COLOR_FAMILIES;
export const COLORS = Object.keys(COLOR_FAMILIES) as Color[];

/** Only solid vs patterned: fine pattern names are too hard to label consistently. */
export const PATTERNS = ["solid", "patterned"] as const;
export type Pattern = (typeof PATTERNS)[number];

/** Warmth = the weather the item is comfortable in on its own (not layered). */
export const WARMTH = {
  0: "no warmth role: bags, belts, jewellery",
  1: "hot, above 25°C / 77°F: tank tops, linen shorts, sundresses, sandals",
  2: "warm, 18–25°C / 64–77°F: t-shirts, shirts, jerseys, light dresses, skirts, shorts, sneakers",
  3: "mild, 12–18°C / 54–64°F: hoodies, light sweaters, blazers, light jackets, jeans, light scarves",
  4: "cool, 3–12°C / 37–54°F: wool sweaters, fleece, wool coats, leather boots, wool hats and scarves",
  5: "cold, below 3°C / 37°F: down jackets, parkas, snow boots, heavy knit hats and scarves",
} as const;
export const WARMTH_LEVELS = [0, 1, 2, 3, 4, 5] as const;
export type Warmth = (typeof WARMTH_LEVELS)[number];
