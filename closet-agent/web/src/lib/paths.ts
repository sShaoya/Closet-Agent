// Where data lives locally: PGlite database + photos in ../database. (Cloud: Supabase, see lib/db/connection.ts and
// lib/storage/.) Tests point CLOSET_DATA_DIR at a temporary folder.
import path from "node:path";

export const DATA_DIR = path.resolve(process.env.CLOSET_DATA_DIR ?? path.join(process.cwd(), "..", "database"));
export const PGLITE_DIR = path.join(DATA_DIR, "pglite"); // local Postgres (PGlite) when DATABASE_URL isn't set
