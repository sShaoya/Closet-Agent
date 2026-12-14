// Print the rows of one SQL query on a local PGlite database, one JSON object per line (used by the verify skill).
// PGlite allows one process per data folder, so this reads a temporary copy: safe while the app is running.
// Run from web/:  node scripts/db-query.mts <pglite dir> "<sql>"
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

const [dir, sql] = process.argv.slice(2);
if (!dir || !sql) throw new Error('usage: node scripts/db-query.mts <pglite dir> "<sql>"');
const copy = fs.mkdtempSync(path.join(os.tmpdir(), "closet-db-query-"));
try {
  fs.cpSync(dir, copy, { recursive: true });
  const db = new PGlite(copy);
  const { rows } = await db.query(sql);
  for (const r of rows) console.log(JSON.stringify(r));
  await db.close();
} finally {
  fs.rmSync(copy, { recursive: true, force: true });
}
