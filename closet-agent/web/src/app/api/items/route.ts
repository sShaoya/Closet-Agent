// GET /api/items -> Catalog { categories: [{ category, subcategories }], items: ItemSummary[] }
// Used by the item picker when reviewing an outfit.
import { withAuth } from "@/lib/auth";
import { connection } from "next/server";
import { listItems } from "@/lib/db/items";
import type { Catalog } from "@/lib/types";
import { itemSummary, usedTaxonomy } from "@/lib/wardrobe";
import { taxonomy } from "@/lib/vocab";

async function handleGET() {
  await connection(); // read the database on every request, never at build time
  const items = await listItems();
  return Response.json({ categories: usedTaxonomy(await taxonomy(), items), items: items.map(itemSummary) } satisfies Catalog);
}

export const GET = withAuth(handleGET);
