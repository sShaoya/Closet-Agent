// /calendar?month=YYYY-MM&day=YYYY-MM-DD — outfit calendar: a month grid with each day's outfit photo;
// the chosen day (default: the month's latest logged day) shows its collage and the items worn.
import { Suspense } from "react";
import OutfitCalendar from "@/components/calendar/OutfitCalendar";

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <Suspense fallback={<p className="p-4 text-neutral-500">Loading your outfits…</p>}>
      <OutfitCalendar searchParams={searchParams} />
    </Suspense>
  );
}
