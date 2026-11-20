// /stats?period=week|month|year — the 5 most and 5 least worn items this week (from Monday), this month or
// this year, counted in days worn, from saved outfits. "Least worn" is spread across categories.
import { Suspense } from "react";
import Stats from "@/components/stats/Stats";

export default function StatsPage({ searchParams }: PageProps<"/stats">) {
  return (
    <Suspense fallback={<p className="p-4 text-neutral-500">Loading stats…</p>}>
      <Stats searchParams={searchParams} />
    </Suspense>
  );
}
