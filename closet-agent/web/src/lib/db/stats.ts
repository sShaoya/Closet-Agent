// Wear statistics, counted from saved outfits.
import { withDb } from "@/lib/db/connection";
import type { WearStat } from "@/lib/types";

const ALL_TIME = "0000-00-00";

/** Per item: days worn since `since` (YYYY-MM-DD; all time if omitted) and the last day worn. Items never worn are absent. */
export function wearStats(since: string = ALL_TIME): Map<number, WearStat> {
  return withDb((db) => {
    const rows = db
      .prepare(
        `SELECT oi.item_id AS id, COUNT(DISTINCT o.worn_on) AS n, MAX(o.worn_on) AS last
         FROM outfit_items oi JOIN outfits o ON o.id = oi.outfit_id
         WHERE o.worn_on >= ?
         GROUP BY oi.item_id`,
      )
      .all(since) as { id: number; n: number; last: string }[];
    return new Map(rows.map((r) => [r.id, { count: r.n, lastWorn: r.last }]));
  });
}

/** Number of days with a logged outfit since `since`. */
export function daysLogged(since: string): number {
  return withDb(
    (db) => (db.prepare("SELECT COUNT(DISTINCT worn_on) AS n FROM outfits WHERE worn_on >= ?").get(since) as { n: number }).n,
  );
}
