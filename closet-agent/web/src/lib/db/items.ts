// Wardrobe items (rows written by pipeline/import_wardrobe.py).
import { query } from "@/lib/db/connection";
import type { Item } from "@/lib/types";

type Row = { id: number; image_path: string; checksum: string | null; category: string; subcategory: string; tags: string };

function toItem(r: Row): Item {
  return {
    id: r.id,
    imagePath: r.image_path,
    checksum: r.checksum,
    category: r.category,
    subcategory: r.subcategory,
    tags: JSON.parse(r.tags),
  };
}

export async function listItems(): Promise<Item[]> {
  const rows = await query<Row>("SELECT id, image_path, checksum, category, subcategory, tags FROM items ORDER BY id");
  return rows.map(toItem);
}

export async function getItem(id: number): Promise<Item | undefined> {
  const [row] = await query<Row>("SELECT id, image_path, checksum, category, subcategory, tags FROM items WHERE id = $1", [id]);
  return row && toItem(row);
}

/** The photo folders items were imported from (category, subcategory), each once. */
export function listFolders(): Promise<{ category: string; subcategory: string }[]> {
  return query(
    "SELECT DISTINCT folder_category AS category, folder_subcategory AS subcategory FROM items ORDER BY category, subcategory",
  );
}
