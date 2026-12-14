// Saved outfits and which wardrobe items each one used.
import { query, transaction } from "@/lib/db/connection";
import type { Outfit, OutfitWithItems } from "@/lib/types";

type Row = { id: number; photo_path: string; collage_path: string | null; worn_on: string; tags: string | null };

/** Record an outfit (photo files already written) and link its items, in one transaction. Returns its id. */
export function insertOutfit(o: {
  photoPath: string;
  collagePath: string | null;
  wornOn: string;
  tags: unknown;
  itemIds: number[];
}): Promise<number> {
  return transaction(async (tx) => {
    const [{ id }] = await tx.query<{ id: number }>(
      "INSERT INTO outfits (photo_path, worn_on, tags, collage_path) VALUES ($1, $2, $3, $4) RETURNING id",
      [o.photoPath, o.wornOn, JSON.stringify(o.tags), o.collagePath],
    );
    for (const itemId of o.itemIds) {
      await tx.query("INSERT INTO outfit_items (outfit_id, item_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [id, itemId]);
    }
    return id;
  });
}

function toOutfit(r: Row): Outfit {
  return {
    id: r.id,
    photoPath: r.photo_path,
    collagePath: r.collage_path,
    wornOn: r.worn_on,
    tags: JSON.parse(r.tags ?? "null"),
  };
}

export async function getOutfit(id: number): Promise<Outfit | undefined> {
  const [r] = await query<Row>("SELECT id, photo_path, collage_path, worn_on, tags FROM outfits WHERE id = $1", [id]);
  return r && toOutfit(r);
}

/** Outfits worn from `from` to `to` (YYYY-MM-DD, both included), oldest first, each with its item ids. */
export async function listOutfitsBetween(from: string, to: string): Promise<OutfitWithItems[]> {
  const rows = await query<Row & { item_ids: number[] }>(
    `SELECT o.id, o.photo_path, o.collage_path, o.worn_on, o.tags,
            ARRAY(SELECT oi.item_id FROM outfit_items oi WHERE oi.outfit_id = o.id ORDER BY oi.item_id) AS item_ids
     FROM outfits o
     WHERE o.worn_on BETWEEN $1 AND $2
     ORDER BY o.worn_on, o.id`,
    [from, to],
  );
  return rows.map((r) => ({ ...toOutfit(r), itemIds: r.item_ids }));
}
