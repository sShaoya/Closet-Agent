// A throwaway data folder (like ../database) for tests: never touches your real wardrobe or closet.db.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Item, Tags } from "@/lib/types";

/** The schema from pipeline/db.py (the one source of truth), so tests use the same tables as the app. */
export function pipelineSchema(): string {
  const src = fs.readFileSync(path.join(__dirname, "..", "..", "..", "pipeline", "db.py"), "utf8");
  const m = src.match(/SCHEMA = """([\s\S]*?)"""/);
  if (!m) throw new Error("SCHEMA not found in pipeline/db.py");
  return m[1];
}

/** New temp data dir with an empty closet.db and the given wardrobe folders ("shoes", "upper_body/coat", …). */
export function makeDataDir(folders: string[] = []): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "closet-test-"));
  for (const f of folders) fs.mkdirSync(path.join(dir, "wardrobe", f), { recursive: true });
  const db = new DatabaseSync(path.join(dir, "closet.db"));
  db.exec(pipelineSchema());
  db.close();
  return dir;
}

export function insertItem(dir: string, item: { category: string; subcategory: string; tags?: Partial<Tags> }): number {
  const db = new DatabaseSync(path.join(dir, "closet.db"));
  try {
    const tags = { ...tagsFor(item.category, item.subcategory), ...item.tags };
    const imagePath = `wardrobe/${item.category}/${item.subcategory}/${Math.random().toString(36).slice(2)}.png`;
    const r = db
      .prepare(
        "INSERT INTO items (image_path, folder_category, folder_subcategory, category, subcategory, tags) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(imagePath, item.category, item.subcategory, item.category, item.subcategory, JSON.stringify(tags));
    return Number(r.lastInsertRowid);
  } finally {
    db.close();
  }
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
    category,
    subcategory,
    tags: tagsFor(category, subcategory, extra),
  };
}

/** Set the modified time of an outfit draft's files (`<id>.jpg` and `<id>.json`) to `seconds` since the epoch. */
export function setDraftTime(dir: string, draftId: string, seconds: number) {
  for (const ext of [".jpg", ".json"]) fs.utimesSync(path.join(dir, "outfits", "drafts", draftId + ext), seconds, seconds);
}
