// The Stats page's content (server component, rendered at request time inside the page's <Suspense>).
import Link from "next/link";
import { connection } from "next/server";
import StatRow from "@/components/stats/StatRow";
import StatsSection from "@/components/stats/StatsSection";
import { periodStart, shortDate } from "@/lib/dates";
import { listItems } from "@/lib/db/items";
import { daysLogged, wearStats } from "@/lib/db/stats";
import { mostWorn, spreadLeastWorn, wearRows } from "@/lib/stats";
import type { Period } from "@/lib/types";
import { taxonomy } from "@/lib/wardrobe";

const PERIODS: { key: Period; label: string; title: string }[] = [
  { key: "week", label: "Week", title: "This week" },
  { key: "month", label: "Month", title: "This month" },
  { key: "year", label: "Year", title: "This year" },
];
const TOP_N = 5;

export default async function Stats({ searchParams }: { searchParams: PageProps<"/stats">["searchParams"] }) {
  const { period: p } = await searchParams;
  await connection(); // request-time: depends on today's date and the current database
  const period: Period = p === "month" || p === "year" ? p : "week";
  const since = periodStart(period);

  const items = await listItems();
  const rows = wearRows(items, await wearStats(since), await wearStats()); // all time: "last worn" of items not worn in this period
  const most = mostWorn(rows, TOP_N);
  const least = spreadLeastWorn(
    rows,
    TOP_N,
    (await taxonomy()).map((t) => t.category),
  );
  const notWorn = rows.filter((r) => r.count === 0).length;
  const days = await daysLogged(since);

  return (
    <div className="px-3 pt-3 pb-10">
      <h1 className="text-xl font-semibold">Stats</h1>
      <div className="mt-3 inline-flex rounded-full border border-neutral-300 bg-white p-0.5">
        {PERIODS.map((x) => (
          <Link
            key={x.key}
            href={`/stats?period=${x.key}`}
            className={`rounded-full px-4 py-1.5 text-sm ${x.key === period ? "bg-neutral-900 text-white" : "text-neutral-600"}`}
          >
            {x.label}
          </Link>
        ))}
      </div>
      <p className="mt-2 text-sm text-neutral-500">
        {PERIODS.find((x) => x.key === period)!.title} (since {shortDate(since)}) · {days} day{days === 1 ? "" : "s"} with an
        outfit logged · {notWorn} of {items.length} items not worn
      </p>

      <StatsSection
        title="Most worn"
        empty={
          most.length === 0 ? "No outfits logged in this period yet. Send one from the chat with the camera button." : undefined
        }
      >
        {most.map((r, i) => (
          <StatRow key={r.item.id} rank={i + 1} row={r} />
        ))}
      </StatsSection>

      <StatsSection title="Least worn">
        {least.map((r, i) => (
          <StatRow key={r.item.id} rank={i + 1} row={r} />
        ))}
        {notWorn > TOP_N && (
          <p className="px-1 pt-1 text-xs text-neutral-500">…and {notWorn - TOP_N} more items not worn in this period.</p>
        )}
      </StatsSection>
    </div>
  );
}
