// A throwaway data folder (like ../database) for tests: never touches your real wardrobe or closet.db.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Item, Tags } from "@/lib/types";

/** New temp data dir with the given wardrobe folders ("shoes", "upper_body/coat", …). Its database (PGlite, in
 * `<dir>/pglite`) is created on first use. Set `process.env.CLOSET_DATA_DIR = dir` before importing app modules. */
export function makeDataDir(folders: string[] = []): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "closet-test-"));
  for (const f of folders) fs.mkdirSync(path.join(dir, "wardrobe", f), { recursive: true });
  return dir;
}

/** Run SQL on the test database (the one in CLOSET_DATA_DIR). Test setup only; app code uses lib/db/. */
export async function testQuery<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
  const { query } = await import("@/lib/db/connection");
  return query<T>(sql, params);
}

export async function insertItem(
  dir: string,
  item: { category: string; subcategory: string; tags?: Partial<Tags> },
): Promise<number> {
  if (process.env.CLOSET_DATA_DIR !== dir) throw new Error("insertItem: set CLOSET_DATA_DIR to this dir first");
  const tags = { ...tagsFor(item.category, item.subcategory), ...item.tags };
  const imagePath = `wardrobe/${item.category}/${item.subcategory}/${Math.random().toString(36).slice(2)}.png`;
  const [r] = await testQuery<{ id: number }>(
    "INSERT INTO items (image_path, folder_category, folder_subcategory, category, subcategory, tags) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    [imagePath, item.category, item.subcategory, item.category, item.subcategory, JSON.stringify(tags)],
  );
  return r.id;
}

export function tagsFor(category: string, subcategory: string, extra: Partial<Tags> = {}): Tags {
  return {
    category,
    subcategory,
    item_type: `${subcategory} item`,
    colors: ["black"],
    pattern: "solid",
    warmth: 2,
    description: "",
    ...extra,
  };
}

/** An in-memory Item (no database). */
export function makeItem(id: number, category: string, subcategory: string, extra: Partial<Tags> = {}): Item {
  return {
    id,
    imagePath: `wardrobe/${category}/${subcategory}/${id}.png`,
    checksum: null,
    category,
    subcategory,
    tags: tagsFor(category, subcategory, extra),
  };
}
