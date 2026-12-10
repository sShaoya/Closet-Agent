// What makes a complete outfit: a top, a bottom and shoes, or a dress and shoes (by item category).
// Outerwear (a top category) and accessories are optional extras.
import type { Item } from "@/lib/types";

/** What `items` lack to be a complete outfit, in words for the user; `[]` = complete. */
export function missingForOutfit(items: Pick<Item, "category">[]): string[] {
  const has = (category: string) => items.some((i) => i.category === category);
  const missing: string[] = [];
  if (!has("dress")) {
    if (has("upper_body") && !has("lower_body")) missing.push("bottom");
    else if (has("lower_body") && !has("upper_body")) missing.push("top");
    else if (!has("upper_body")) missing.push("top and bottom, or a dress");
  }
  if (!has("shoes")) missing.push("shoes");
  return missing;
}
