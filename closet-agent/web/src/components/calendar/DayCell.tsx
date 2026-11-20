// One day of the calendar. With an outfit: its photo, tap to open the collage. Without: just the date.
import Link from "next/link";
import { calendarHref, outfitPhotoUrl } from "@/lib/links";
import type { CalendarDay, OutfitWithItems } from "@/lib/types";

export default function DayCell({
  month,
  day,
  outfits,
  isToday,
}: {
  month: string;
  day: CalendarDay;
  outfits: OutfitWithItems[];
  isToday: boolean;
}) {
  if (!day.isInMonth) return <div aria-hidden className="aspect-square" />;
  const [first] = outfits;
  if (!first) {
    return (
      <div className="flex aspect-square items-start justify-center pt-1.5">
        <span
          className={`text-xs ${isToday ? "flex h-5 w-5 items-center justify-center rounded-full bg-neutral-900 font-semibold text-white" : "text-neutral-400"}`}
        >
          {day.day}
        </span>
      </div>
    );
  }
  return (
    <Link
      href={calendarHref(month, day.date)}
      scroll={false}
      aria-label={`${day.date}, ${outfits.length} outfit${outfits.length > 1 ? "s" : ""}`}
      className={`relative block aspect-square overflow-hidden rounded-lg ${isToday ? "ring-2 ring-neutral-900" : ""}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- /api/outfits/:id/photo already resizes and caches */}
      <img
        src={outfitPhotoUrl(first.id, 160)}
        srcSet={`${outfitPhotoUrl(first.id, 160)} 1x, ${outfitPhotoUrl(first.id, 320)} 2x`}
        alt=""
        className="h-full w-full object-cover"
      />
      <span className="absolute top-0.5 left-1 rounded bg-white/80 px-0.5 text-[11px] font-semibold text-neutral-900">
        {day.day}
      </span>
      {outfits.length > 1 && (
        <span className="absolute right-0.5 bottom-0.5 rounded bg-neutral-900 px-1 text-[10px] text-white">
          +{outfits.length - 1}
        </span>
      )}
    </Link>
  );
}
