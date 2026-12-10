// Where data lives. Local dev: SQLite + photos in ../database (shared with the Python pipeline).
// Tests point CLOSET_DATA_DIR at a temporary folder.
import path from "node:path";

export const DATA_DIR = path.resolve(process.env.CLOSET_DATA_DIR ?? path.join(process.cwd(), "..", "database"));
export const DB_PATH = path.join(DATA_DIR, "closet.db");
export const WARDROBE_DIR = path.join(DATA_DIR, "wardrobe");
export const OUTFITS_DIR = path.join(DATA_DIR, "outfits");
export const RECOMMENDATIONS_DIR = path.join(DATA_DIR, "recommendations"); // collages of recommended outfits

/** Absolute path of a file stored relative to DATA_DIR (item photos, outfit photos, collages). */
export function dataFile(relPath: string): string {
  return path.join(DATA_DIR, relPath);
}
