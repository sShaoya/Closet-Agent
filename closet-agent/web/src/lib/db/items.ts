// Wardrobe items (rows written by pipeline/import_wardrobe.py).
import { withDb } from "@/lib/db/connection";
import type { Item } from "@/lib/types";

type Row = { id: number; image_path: string; category: string; subcategory: string; tags: string };

function toItem(r: Row): Item {
  return { id: r.id, imagePath: r.image_path, category: r.category, subcategory: r.subcategory, tags: JSON.parse(r.tags) };
}

export function listItems(): Item[] {
  return withDb((db) => {
    const rows = db.prepare("SELECT id, image_path, category, subcategory, tags FROM items ORDER BY id").all() as Row[];
    return rows.map(toItem);
  });
}

export function getItem(id: number): Item | undefined {
  return withDb((db) => {
    const row = db.prepare("SELECT id, image_path, category, subcategory, tags FROM items WHERE id = ?").get(id) as
      Row | undefined;
    return row && toItem(row);
  });
}
