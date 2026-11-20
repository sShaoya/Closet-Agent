// One ranked item on the Stats page; links to its subcategory in the wardrobe.
import Link from "next/link";
import { shortDate } from "@/lib/dates";
import { pretty } from "@/lib/format";
import { wardrobeHref } from "@/lib/links";
import type { WearRow } from "@/lib/types";
import { photoUrl } from "@/lib/wardrobe";

export default function StatRow({ rank, row }: { rank: number; row: WearRow }) {
  const { item, count, lastWorn } = row;
  return (
    <Link
      href={wardrobeHref(item.category, item.subcategory)}
      className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-2 hover:border-neutral-400"
    >
      <span className="w-5 text-center text-sm font-semibold text-neutral-400">{rank}</span>
      {/* eslint-disable-next-line @next/next/no-img-element -- /api/photos already resizes */}
      <img src={photoUrl(item, 160)} alt={item.tags.item_type} className="h-14 w-14 shrink-0 rounded-lg object-contain" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.tags.item_type}</p>
        <p className="text-xs text-neutral-500">
          {pretty(item.subcategory)} · {lastWorn ? `last worn ${shortDate(lastWorn)}` : "never worn"}
        </p>
      </div>
      <span className={`shrink-0 text-lg font-semibold ${count ? "" : "text-neutral-300"}`}>{count}×</span>
    </Link>
  );
}
