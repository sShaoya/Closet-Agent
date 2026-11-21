// A grid of item tiles to pick from (item picker).
import ItemTile from "@/components/shared/ItemTile";
import type { ItemSummary } from "@/lib/types";

export default function ItemGrid({ items, pickItem }: { items: ItemSummary[]; pickItem: (item: ItemSummary) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {items.map((it) => (
        <button key={it.id} onClick={() => pickItem(it)} className="group text-left">
          <ItemTile photoUrl={it.photoUrl} name={it.itemType} className="group-hover:border-neutral-900" />
        </button>
      ))}
    </div>
  );
}
