// One tile per subcategory, each with a cover photo picked by the caller.
import Link from "next/link";
import { itemCount, pretty } from "@/lib/format";
import { wardrobeHref } from "@/lib/links";
import type { CategoryGroup, Item } from "@/lib/types";
import { photoUrl } from "@/lib/wardrobe";

export default function SubcategoryTiles({ group, covers }: { group: CategoryGroup; covers: Record<string, Item> }) {
  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-6 bg-white px-3 py-6 sm:grid-cols-4 lg:grid-cols-6">
      {group.subcategories.map((s) => {
        const cover = covers[s.subcategory];
        return (
          <Link key={s.subcategory} href={wardrobeHref(group.category, s.subcategory)} className="group text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- /api/photos already resizes and caches */}
            <img
              src={photoUrl(cover, 320)}
              srcSet={`${photoUrl(cover, 320)} 1x, ${photoUrl(cover, 800)} 2x`}
              alt={s.subcategory}
              className="mx-auto aspect-square w-full object-contain transition group-hover:scale-105"
            />
            <p className="mt-2 font-bold">{pretty(s.subcategory)}</p>
            <p className="text-xs text-neutral-400">{itemCount(s.items.length)}</p>
          </Link>
        );
      })}
    </div>
  );
}
