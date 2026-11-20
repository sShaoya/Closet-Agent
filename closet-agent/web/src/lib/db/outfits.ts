// Saved outfits and which wardrobe items each one used.
import { withDb } from "@/lib/db/connection";
import type { Outfit, OutfitWithItems } from "@/lib/types";

type Row = { id: number; photo_path: string; collage_path: string | null; worn_on: string; tags: string | null };

/** Record an outfit (photo files already written) and link its items, in one transaction. Returns its id. */
export function insertOutfit(o: {
  photoPath: string;
  collagePath: string | null;
  wornOn: string;
  tags: unknown;
  itemIds: number[];
}) {
  return withDb(
    (db) => {
      db.exec("PRAGMA foreign_keys = ON; BEGIN");
      try {
        const { lastInsertRowid } = db
          .prepare("INSERT INTO outfits (photo_path, worn_on, tags, collage_path) VALUES (?, ?, ?, ?)")
          .run(o.photoPath, o.wornOn, JSON.stringify(o.tags), o.collagePath);
        const link = db.prepare("INSERT OR IGNORE INTO outfit_items (outfit_id, item_id) VALUES (?, ?)");
        for (const itemId of o.itemIds) link.run(lastInsertRowid, itemId);
        db.exec("COMMIT");
        return Number(lastInsertRowid);
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    { isWritable: true },
  );
}

export function getOutfit(id: number): Outfit | undefined {
  return withDb((db) => {
    const r = db.prepare("SELECT id, photo_path, collage_path, worn_on, tags FROM outfits WHERE id = ?").get(id) as
      Row | undefined;
    return (
      r && {
        id: r.id,
        photoPath: r.photo_path,
        collagePath: r.collage_path,
        wornOn: r.worn_on,
        tags: JSON.parse(r.tags ?? "null"),
      }
    );
  });
}

/** Outfits worn from `from` to `to` (YYYY-MM-DD, both included), oldest first, each with its item ids. */
export function listOutfitsBetween(from: string, to: string): OutfitWithItems[] {
  return withDb((db) => {
    const rows = db
      .prepare(
        `SELECT o.id, o.photo_path, o.collage_path, o.worn_on, o.tags,
                (SELECT json_group_array(oi.item_id) FROM outfit_items oi WHERE oi.outfit_id = o.id) AS item_ids
         FROM outfits o
         WHERE o.worn_on BETWEEN ? AND ?
         ORDER BY o.worn_on, o.id`,
      )
      .all(from, to) as (Row & { item_ids: string })[];
    return rows.map((r) => ({
      id: r.id,
      photoPath: r.photo_path,
      collagePath: r.collage_path,
      wornOn: r.worn_on,
      tags: JSON.parse(r.tags ?? "null"),
      itemIds: JSON.parse(r.item_ids),
    }));
  });
}
