// Most and least worn items for the Stats page.
import type { Item, WearRow, WearStat } from "@/lib/types";

/** Every item with its wear count in the period and its last worn day ever. */
export function wearRows(items: Item[], inPeriod: Map<number, WearStat>, allTime: Map<number, WearStat>): WearRow[] {
  return items.map((item) => ({
    item,
    count: inPeriod.get(item.id)?.count ?? 0,
    lastWorn: allTime.get(item.id)?.lastWorn ?? null,
  }));
}

/** The `n` most worn items (worn at least once): highest count, then most recently worn. */
export function mostWorn(rows: WearRow[], n: number): WearRow[] {
  return rows
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || (b.lastWorn ?? "").localeCompare(a.lastWorn ?? ""))
    .slice(0, n);
}

/** The `n` least worn items, spread across categories: lowest count first; among items with the same count,
 * take one per category in turn (in `categoryOrder`), each category's longest-unworn item first. */
export function spreadLeastWorn(rows: WearRow[], n: number, categoryOrder: string[]): WearRow[] {
  const rank = (c: string) => (categoryOrder.includes(c) ? categoryOrder.indexOf(c) : categoryOrder.length);
  const byStaleness = (a: WearRow, b: WearRow) => (a.lastWorn ?? "").localeCompare(b.lastWorn ?? "") || a.item.id - b.item.id;
  const out: WearRow[] = [];
  const counts = [...new Set(rows.map((r) => r.count))].sort((a, b) => a - b);
  for (const count of counts) {
    const queues = new Map<string, WearRow[]>(); // category -> its items with this count, stalest first
    for (const r of rows.filter((x) => x.count === count).sort(byStaleness)) {
      queues.set(r.item.category, [...(queues.get(r.item.category) ?? []), r]);
    }
    const cats = [...queues.keys()].sort((a, b) => rank(a) - rank(b));
    while (out.length < n && cats.some((c) => queues.get(c)!.length)) {
      for (const c of cats) {
        const next = queues.get(c)!.shift();
        if (next && out.length < n) out.push(next);
      }
    }
    if (out.length >= n) break;
  }
  return out;
}
