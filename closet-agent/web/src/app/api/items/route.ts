// GET /api/items -> Catalog { categories: [{ category, subcategories }], items: ItemSummary[] }
// Used by the item picker when reviewing an outfit.
import { connection } from "next/server";
import { listItems } from "@/lib/db/items";
import type { Catalog } from "@/lib/types";
import { itemSummary, taxonomy } from "@/lib/wardrobe";

export async function GET() {
  await connection(); // read the database on every request, never at build time
  return Response.json({ categories: taxonomy(), items: listItems().map(itemSummary) } satisfies Catalog);
}
