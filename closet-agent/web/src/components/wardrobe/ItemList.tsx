// The items of one subcategory (or of a category without subcategories), as a grid of cards.
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import ItemCard from "@/components/wardrobe/ItemCard";
import { pretty } from "@/lib/format";
import { wardrobeHref } from "@/lib/links";
import type { CategoryGroup, Item, WearStat } from "@/lib/types";

export default function ItemList({
  group,
  items,
  title,
  hasBackLink,
  stats,
}: {
  group: CategoryGroup;
  items: Item[];
  title?: string;
  hasBackLink: boolean;
  stats: Map<number, WearStat>;
}) {
  return (
    <section className="px-3 pt-3">
      {hasBackLink && (
        <Link
          href={wardrobeHref(group.category)}
          aria-label={`Back to ${pretty(group.category)}`}
          className="inline-flex items-center gap-0.5 text-sm text-neutral-500 hover:text-neutral-900"
        >
          <ChevronLeft size={16} />
          {pretty(group.category)}
        </Link>
      )}
      <h2 className="mt-1 mb-3 text-xl font-semibold">
        {pretty(title ?? group.category)} <span className="text-neutral-400">{items.length}</span>
      </h2>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {items.map((it) => (
          <ItemCard key={it.id} item={it} stat={stats.get(it.id)} />
        ))}
      </div>
    </section>
  );
}
