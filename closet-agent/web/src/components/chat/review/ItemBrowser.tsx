"use client";

// Inside the item picker: category tabs -> subcategory pills -> photo grid (suggestions first).
// Suspends until the wardrobe catalog has loaded (React's use(); the picker shows "Loading…").
import { use, useState } from "react";
import ItemGrid from "@/components/chat/review/ItemGrid";
import { loadCatalog, pickerItems } from "@/lib/catalog";
import { pretty } from "@/lib/format";
import type { ItemSummary } from "@/lib/types";

export default function ItemBrowser({
  startType,
  suggestions,
  pickItem,
}: {
  startType?: string;
  suggestions: ItemSummary[];
  pickItem: (item: ItemSummary) => void;
}) {
  const result = use(loadCatalog());
  const [startCat, startSub] = (startType ?? "").split("/");
  const [cat, setCat] = useState<string | null>(startCat || null);
  const [sub, setSub] = useState<string | null>(startSub ?? null);

  if ("error" in result) return <p className="p-4 text-red-700">{result.error}</p>;
  const { catalog } = result;
  const category = catalog.categories.find((c) => c.category === cat) ?? catalog.categories[0];
  if (!category) return <p className="p-4 text-neutral-500">Your wardrobe is empty.</p>;
  const hasSubs = category.subcategories.length > 1;
  const shown = pickerItems(catalog.items, suggestions, category.category, sub, hasSubs);

  const handleCategoryClick = (c: string) => {
    setCat(c);
    setSub(null);
  };
  const handleSubcategoryClick = (s: string | null) => setSub(s);

  return (
    <>
      <div className="flex shrink-0 overflow-x-auto border-b border-neutral-200">
        {catalog.categories.map((c) => (
          <button
            key={c.category}
            onClick={() => handleCategoryClick(c.category)}
            className={`shrink-0 border-b-2 px-3 py-2.5 text-xs font-bold tracking-wide whitespace-nowrap uppercase ${
              c.category === category.category ? "border-neutral-900" : "border-transparent text-neutral-400"
            }`}
          >
            {pretty(c.category)}
          </button>
        ))}
      </div>
      {hasSubs && (
        <div className="flex shrink-0 gap-2 overflow-x-auto px-3 py-2">
          {[null, ...category.subcategories].map((s) => (
            <button
              key={s ?? "all"}
              onClick={() => handleSubcategoryClick(s)}
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs whitespace-nowrap ${sub === s ? "bg-neutral-900 text-white" : "border border-neutral-300"}`}
            >
              {s ? pretty(s) : "All"}
            </button>
          ))}
        </div>
      )}
      <div className="overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {shown.suggestions.length > 0 && (
          <p className="mt-2 mb-1 text-xs font-medium text-neutral-500 uppercase">Closest matches</p>
        )}
        <ItemGrid items={shown.suggestions} pickItem={pickItem} />
        {shown.suggestions.length > 0 && shown.rest.length > 0 && (
          <p className="mt-3 mb-1 text-xs font-medium text-neutral-500 uppercase">Everything else</p>
        )}
        <ItemGrid items={shown.rest} pickItem={pickItem} />
        {shown.total === 0 && <p className="py-6 text-center text-sm text-neutral-500">No items here.</p>}
      </div>
    </>
  );
}
