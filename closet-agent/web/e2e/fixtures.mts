// The fake wardrobe and outfits for the e2e tests: e2e/seed.mts writes them, the tests read them to know what to
// expect. Outfit dates are relative to the day the seed runs (server local time), so Week, Month and Year each have
// outfits whatever the date. Imported by node (seed) and Playwright (tests): keep it plain, no imports.

/** A date as YYYY-MM-DD in local time (same as ymd() in src/lib/dates.ts; outfits are stored this way). */
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Every category has items. Upper and Lower body have several subcategory tiles; Accessories has items in only one
// subcategory (still tiles: the taxonomy file gives it subcategories). Dress is flat (the taxonomy file lists no
// subcategories for it); the shoes here are tagged "shoes", a subcategory the file doesn't list.
export const ITEMS: { category: string; subcategory: string; itemType: string; color: string }[] = [
  { category: "upper_body", subcategory: "coat", itemType: "wool coat", color: "#4b5563" },
  { category: "upper_body", subcategory: "t-shirt", itemType: "white t-shirt", color: "#f5f5f5" },
  { category: "upper_body", subcategory: "blazer", itemType: "navy blazer", color: "#1e293b" },
  { category: "lower_body", subcategory: "jeans", itemType: "straight-leg jeans", color: "#1e3a8a" },
  { category: "lower_body", subcategory: "jeans", itemType: "black jeans", color: "#111827" },
  { category: "lower_body", subcategory: "pants", itemType: "linen pants", color: "#d6d3d1" },
  { category: "dress", subcategory: "dress", itemType: "slip dress", color: "#be185d" },
  { category: "dress", subcategory: "dress", itemType: "midi dress", color: "#7c3aed" },
  { category: "shoes", subcategory: "shoes", itemType: "canvas sneakers", color: "#dc2626" },
  { category: "shoes", subcategory: "shoes", itemType: "leather boots", color: "#78350f" },
  { category: "accessories", subcategory: "bags", itemType: "shoulder bag", color: "#a16207" },
  { category: "shoes", subcategory: "shoes", itemType: "loafers", color: "#57534e" },
  { category: "shoes", subcategory: "shoes", itemType: "running shoes", color: "#0d9488" },
];

const now = new Date();
export const TODAY = ymd(now);
const FIRST_OF_MONTH = ymd(new Date(now.getFullYear(), now.getMonth(), 1));
const FIRST_OF_YEAR = ymd(new Date(now.getFullYear(), 0, 1));
// Not Dec 31: the week of Jan 1 can start as early as Dec 26.
export const LAST_YEAR = ymd(new Date(now.getFullYear() - 1, 11, 24));

// Two outfits today (the t-shirt is in both: one day, counted once). The 1st of the month is in Month but not in
// Week (unless this week contains the 1st); Jan 1 is in Year, and in Week only during its own week; Dec 24 last year
// is in no period. "black jeans", "midi dress", "leather boots", "loafers" and "running shoes" are never worn: the
// Wardrobe shows both "Worn …" and "Not worn yet", and Week always has more than 5 items not worn, so Stats shows
// "…and N more" (tests/e2eFixtures.test.ts checks the days around the new year).
export const OUTFITS: { wornOn: string; items: string[] }[] = [
  { wornOn: TODAY, items: ["straight-leg jeans", "white t-shirt", "canvas sneakers"] },
  { wornOn: TODAY, items: ["white t-shirt", "wool coat"] },
  { wornOn: FIRST_OF_MONTH, items: ["white t-shirt", "linen pants"] },
  { wornOn: FIRST_OF_YEAR, items: ["slip dress", "shoulder bag"] },
  { wornOn: LAST_YEAR, items: ["navy blazer"] },
];

/** What the Stats page should show for outfits since `since`: days logged, each worn item's count of days, and
 * each item's last worn day of all time (rows show that, not the period's). */
export function expectedStats(since: string): { days: number; counts: Map<string, number>; lastWorn: Map<string, string> } {
  const inPeriod = OUTFITS.filter((o) => o.wornOn >= since);
  const daysByItem = new Map<string, Set<string>>();
  for (const o of inPeriod) for (const it of o.items) daysByItem.set(it, (daysByItem.get(it) ?? new Set()).add(o.wornOn));
  const lastWorn = new Map<string, string>();
  for (const o of OUTFITS) for (const it of o.items) if (o.wornOn > (lastWorn.get(it) ?? "")) lastWorn.set(it, o.wornOn);
  return {
    days: new Set(inPeriod.map((o) => o.wornOn)).size,
    counts: new Map([...daysByItem].map(([it, days]) => [it, days.size])),
    lastWorn,
  };
}
