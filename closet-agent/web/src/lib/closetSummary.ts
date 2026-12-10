// The whole wardrobe as compact text for the candidate prompt (call 2): one line per item, grouped by category / subcategory,
// with its tags and wear history, so Claude can shortlist items by id.
import type { Item, Taxonomy, WearStat } from "@/lib/types";
import { groupItems } from "@/lib/wardrobe";

/** "worn 2×, last 2026-11-15" or "never worn". */
export function wearText(stat: WearStat | undefined): string {
  return stat?.lastWorn ? `worn ${stat.count}×, last ${stat.lastWorn}` : "never worn";
}

/** One item: "#140 wool coat | grey | solid | warmth 4 | worn 2×, last 2026-11-15 | <description>". */
export function itemLine(item: Item, stat: WearStat | undefined): string {
  const t = item.tags;
  const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
  return [
    `#${item.id} ${oneLine(t.item_type)}`,
    t.colors.join("/"),
    t.pattern,
    `warmth ${t.warmth}`,
    wearText(stat),
    oneLine(t.description),
  ].join(" | ");
}

/** Every item, grouped under "## category / subcategory" headings in taxonomy order. */
export function closetSummary(items: Item[], stats: Map<number, WearStat>, tax: Taxonomy): string {
  return groupItems(items, tax)
    .flatMap(({ category, subcategories }) =>
      subcategories.map(
        ({ subcategory, items: group }) =>
          `## ${category} / ${subcategory}\n` + group.map((it) => `- ${itemLine(it, stats.get(it.id))}`).join("\n"),
      ),
    )
    .join("\n\n");
}
