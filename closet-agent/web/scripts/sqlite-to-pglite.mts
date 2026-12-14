// One-time: copy the old SQLite database (database/closet.db) into a local PGlite database (database/pglite/),
// keeping every id. Local dev and the verify skill use that copy; the cloud has its own (pipeline/migrate_to_supabase.py).
// Reads closet.db read-only and never changes it.
// Run from web/:  node scripts/sqlite-to-pglite.mts [--from <closet.db>] [--to <pglite dir>] [--replace]
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { PGlite } from "@electric-sql/pglite";

const CLOSET_AGENT = path.resolve(import.meta.dirname, "..", "..");
const { values } = parseArgs({
  options: {
    from: { type: "string", default: path.join(CLOSET_AGENT, "database", "closet.db") },
    to: { type: "string", default: path.join(CLOSET_AGENT, "database", "pglite") },
    replace: { type: "boolean", default: false },
  },
});
const from = path.resolve(values.from!);
const to = path.resolve(values.to!);

if (!fs.existsSync(from)) throw new Error(`no SQLite database at ${from}`);
if (fs.existsSync(to)) {
  if (!values.replace) throw new Error(`${to} already exists: pass --replace to rebuild it`);
  fs.rmSync(to, { recursive: true, force: true });
}

const src = new DatabaseSync(from, { readOnly: true });
const dst = new PGlite(to);
await dst.exec(fs.readFileSync(path.join(CLOSET_AGENT, "pipeline", "schema.sql"), "utf8"));

const TABLES = {
  items: ["id", "image_path", "folder_category", "folder_subcategory", "category", "subcategory", "tags", "created_at"],
  outfits: ["id", "photo_path", "worn_on", "tags", "collage_path", "created_at"],
  outfit_items: ["outfit_id", "item_id"],
} as const;

const counts: Record<string, number> = {};
await dst.transaction(async (tx) => {
  for (const [table, cols] of Object.entries(TABLES)) {
    const rows = src.prepare(`SELECT ${cols.join(", ")} FROM ${table}`).all() as Record<string, unknown>[];
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(", ");
    for (const r of rows) {
      await tx.query(
        `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${placeholders})`,
        cols.map((c) => r[c]),
      );
    }
    counts[table] = rows.length;
  }
  // Ids were copied, so move each id counter past the highest one.
  for (const table of ["items", "outfits"]) {
    await tx.query(
      `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 0) + 1, false)`,
    );
  }
});
src.close();
await dst.close();
console.log(`sqlite-to-pglite: ${counts.items} items, ${counts.outfits} outfits, ${counts.outfit_items} outfit items → ${to}`);
