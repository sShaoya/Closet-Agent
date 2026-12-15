// The Calendar page's content (server component, rendered at request time inside the page's <Suspense>).
// ?day=YYYY-MM-DD opens that day's collages in a modal (kept in the URL, so the back gesture closes it).
import Link from "next/link";
import { connection } from "next/server";
import CollageModal from "@/components/calendar/CollageModal";
import MonthGrid from "@/components/calendar/MonthGrid";
import { monthGrid, monthLabel, monthRange, openDay, outfitsByDay, parseDay, parseMonth, shiftMonth } from "@/lib/calendar";
import { localDate, shortDate } from "@/lib/dates";
import { listOutfitsBetween } from "@/lib/db/outfits";
import { calendarHref, collageUrl, outfitPhotoUrl } from "@/lib/links";

type SearchParams = { month?: string | string[]; day?: string | string[] };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function OutfitCalendar({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  await connection(); // request-time: today's date and the current database
  const month = parseMonth(one(params.month));
  const { first, last } = monthRange(month);
  const byDay = outfitsByDay(await listOutfitsBetween(first, last));
  const day = openDay(parseDay(one(params.day), month), byDay);

  return (
    <div className="mx-auto w-full max-w-lg px-3 pt-3 pb-10">
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-semibold">{monthLabel(month)}</h1>
        <span className="text-sm text-neutral-500">
          · {byDay.size} day{byDay.size === 1 ? "" : "s"} logged
        </span>
        <nav className="ml-auto flex gap-1">
          <Link
            href={calendarHref(shiftMonth(month, -1))}
            aria-label="Previous month"
            className="rounded-full px-3 py-1 text-lg hover:bg-neutral-100"
          >
            ‹
          </Link>
          <Link
            href={calendarHref(shiftMonth(month, 1))}
            aria-label="Next month"
            className="rounded-full px-3 py-1 text-lg hover:bg-neutral-100"
          >
            ›
          </Link>
        </nav>
      </div>
      <MonthGrid month={month} weeks={monthGrid(month)} byDay={byDay} today={localDate()} />
      {byDay.size === 0 && (
        <p className="mt-4 text-sm text-neutral-500">
          No outfits logged this month. Send one from the chat with the camera button.
        </p>
      )}
      {day && (
        <CollageModal
          key={day}
          title={shortDate(day)}
          closeHref={calendarHref(month)}
          images={byDay.get(day)!.map((o) => ({
            src: o.collagePath ? collageUrl(o.id) : outfitPhotoUrl(o.id, 1200),
            alt: `Outfit collage, ${day}`,
          }))}
        />
      )}
    </div>
  );
}
