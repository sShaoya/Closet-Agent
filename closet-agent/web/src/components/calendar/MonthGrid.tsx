// The month as a Monday-first grid of DayCells.
import DayCell from "@/components/calendar/DayCell";
import type { CalendarDay, OutfitWithItems } from "@/lib/types";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function MonthGrid({
  month,
  weeks,
  byDay,
  today,
}: {
  month: string;
  weeks: CalendarDay[][];
  byDay: Map<string, OutfitWithItems[]>;
  today: string;
}) {
  return (
    <div className="mt-3">
      <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[11px] font-medium text-neutral-400 uppercase" aria-hidden>
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0].date} className="grid grid-cols-7 gap-1 pb-1">
          {week.map((d) => (
            <DayCell key={d.date} month={month} day={d} outfits={byDay.get(d.date) ?? []} isToday={d.date === today} />
          ))}
        </div>
      ))}
    </div>
  );
}
