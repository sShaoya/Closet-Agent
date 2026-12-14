// Wear statistics, counted from saved outfits.
import { query } from "@/lib/db/connection";
import type { WearStat } from "@/lib/types";

const ALL_TIME = "0000-00-00";

/** Per item: days worn since `since` (YYYY-MM-DD; all time if omitted) and the last day worn. Items never worn are absent. */
export async function wearStats(since: string = ALL_TIME): Promise<Map<number, WearStat>> {
  const rows = await query<{ id: number; n: number; last: string }>(
    `SELECT oi.item_id AS id, COUNT(DISTINCT o.worn_on)::int AS n, MAX(o.worn_on) AS last
     FROM outfit_items oi JOIN outfits o ON o.id = oi.outfit_id
     WHERE o.worn_on >= $1
     GROUP BY oi.item_id`,
    [since],
  );
  return new Map(rows.map((r) => [r.id, { count: r.n, lastWorn: r.last }]));
}

/** Number of days with a logged outfit since `since`. */
export async function daysLogged(since: string): Promise<number> {
  const [r] = await query<{ n: number }>("SELECT COUNT(DISTINCT worn_on)::int AS n FROM outfits WHERE worn_on >= $1", [since]);
  return r.n;
}
