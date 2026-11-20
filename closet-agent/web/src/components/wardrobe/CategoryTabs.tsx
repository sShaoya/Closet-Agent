// Category tabs along the top of the wardrobe page (sticky under the phone's top bar).
import Link from "next/link";
import { pretty } from "@/lib/format";
import { wardrobeHref } from "@/lib/links";
import type { CategoryGroup } from "@/lib/types";

export default function CategoryTabs({ groups, active }: { groups: CategoryGroup[]; active: string }) {
  return (
    <div className="sticky top-[calc(env(safe-area-inset-top)+49px)] z-10 flex overflow-x-auto border-b border-neutral-200 bg-white md:top-0">
      {groups.map((g) => (
        <Link
          key={g.category}
          href={wardrobeHref(g.category)}
          className={`min-w-[6.5rem] flex-1 shrink-0 border-b-2 px-3 py-3 text-center text-sm font-bold tracking-wide whitespace-nowrap uppercase ${
            g.category === active ? "border-neutral-900 text-neutral-900" : "border-transparent text-neutral-400"
          }`}
        >
          {pretty(g.category)}
        </Link>
      ))}
    </div>
  );
}
