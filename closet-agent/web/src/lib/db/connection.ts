// Opening the SQLite database. The schema is created by pipeline/db.py.
// When moving to Supabase, rewrite lib/db/; nothing outside it runs SQL.
import { DatabaseSync } from "node:sqlite";
import { DB_PATH } from "@/lib/paths";

/** Open the database, run `fn`, always close it. */
export function withDb<T>(fn: (db: DatabaseSync) => T, options: { isWritable?: boolean } = {}): T {
  const db = new DatabaseSync(DB_PATH, { readOnly: !options.isWritable });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
