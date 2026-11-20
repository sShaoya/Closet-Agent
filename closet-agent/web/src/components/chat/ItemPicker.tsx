"use client";

// Bottom sheet for choosing a wardrobe item. The sheet itself; its contents (tabs + photos) are ItemBrowser,
// shown once the wardrobe has loaded.
import { Suspense } from "react";
import ItemBrowser from "@/components/chat/ItemBrowser";
import type { ItemSummary } from "@/lib/types";

export default function ItemPicker({
  title,
  startType,
  suggestions = [],
  pickItem,
  close,
}: {
  title: string;
  startType?: string; // "category/subcategory" or "category" to open at
  suggestions?: ItemSummary[]; // shown first
  pickItem: (item: ItemSummary) => void;
  close: () => void;
}) {
  const handlePanelClick = (e: React.MouseEvent) => e.stopPropagation(); // clicks inside don't close the sheet

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={close}>
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-t-2xl bg-white sm:rounded-2xl"
        onClick={handlePanelClick}
      >
        <div className="flex items-center border-b border-neutral-200 px-4 py-3">
          <p className="font-semibold">{title}</p>
          <button
            onClick={close}
            className="ml-auto rounded-full px-2 text-xl text-neutral-500 hover:bg-neutral-100"
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <Suspense fallback={<p className="p-4 text-neutral-500">Loading your wardrobe…</p>}>
          <ItemBrowser startType={startType} suggestions={suggestions} pickItem={pickItem} />
        </Suspense>
      </div>
    </div>
  );
}
