// The item picker's data (GET /api/items), fetched once per page load, and what it shows for a tab.
import type { Catalog, ItemSummary } from "@/lib/types";

export type CatalogResult = { catalog: Catalog } | { error: string };

const RETRY_AFTER_MS = 5000;
let cached: { promise: Promise<CatalogResult>; failedAt?: number } | null = null;

/** Never rejects (React's use() would need an error boundary): failures come back as { error }.
 * The same promise is returned on every call (use() needs that), except that a failed load is retried once
 * RETRY_AFTER_MS have passed — not sooner, or React's re-render after the failure would fetch in a loop. */
export function loadCatalog(fetchFn: typeof fetch = fetch, now: () => number = Date.now): Promise<CatalogResult> {
  if (cached?.failedAt !== undefined && now() - cached.failedAt >= RETRY_AFTER_MS) cached = null;
  if (!cached) {
    const entry: { promise: Promise<CatalogResult>; failedAt?: number } = {
      promise: fetchFn("/api/items")
        .then(async (r) => {
          if (!r.ok) throw new Error(`status ${r.status}`);
          return { catalog: (await r.json()) as Catalog };
        })
        .catch(() => {
          entry.failedAt = now();
          return { error: "Couldn't load your wardrobe. Close this and try again." };
        }),
    };
    cached = entry;
  }
  return cached.promise;
}

/** Forget the cached catalog (tests). */
export function resetCatalogCache() {
  cached = null;
}

/** For the chosen category (and subcategory, if the category has several): the suggestions in it, then everything else. */
export function pickerItems(
  items: ItemSummary[],
  suggestions: ItemSummary[],
  category: string,
  subcategory: string | null,
  hasSubcategories: boolean,
) {
  const isShown = (i: ItemSummary) =>
    i.category === category && (!hasSubcategories || !subcategory || i.subcategory === subcategory);
  const shownSuggestions = suggestions.filter(isShown);
  const all = items.filter(isShown);
  const rest = all.filter((i) => !shownSuggestions.some((s) => s.id === i.id));
  return { suggestions: shownSuggestions, rest, total: all.length };
}
