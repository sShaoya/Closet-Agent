// Fake data for the e2e tests: rebuilds closet-agent/.e2e/data (or $CLOSET_DATA_DIR) from scratch.
// Never touches the real database/. Run: node e2e/seed.mts (Playwright's webServer runs it before `next build`).
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import sharp from "sharp";

const CLOSET_AGENT = path.resolve(import.meta.dirname, "..", "..");
const DATA_DIR = path.resolve(process.env.CLOSET_DATA_DIR ?? path.join(CLOSET_AGENT, ".e2e", "data"));
if (DATA_DIR === path.join(CLOSET_AGENT, "database")) throw new Error("seed: refusing to overwrite the real database/");

// Every category has items. Upper and Lower body have several subcategory tiles; Accessories has one subfolder
// (still tiles, not flat). Flat categories (dress, shoes) have no subfolder, like the real wardrobe.
// `folder` (optional) is where the photo is stored when it differs from the tag: the blazer sits in tops/.
// `worn` items are in the one seeded outfit; the other jeans is not worn, so both card texts show.
const ITEMS: { category: string; subcategory: string; itemType: string; color: string; folder?: string; worn?: boolean }[] = [
  { category: "upper_body", subcategory: "coat", itemType: "wool coat", color: "#4b5563" },
  { category: "upper_body", subcategory: "t-shirt", itemType: "white t-shirt", color: "#f5f5f5" },
  { category: "upper_body", subcategory: "blazer", itemType: "navy blazer", color: "#1e293b", folder: "tops" },
  { category: "lower_body", subcategory: "jeans", itemType: "straight-leg jeans", color: "#1e3a8a", worn: true },
  { category: "lower_body", subcategory: "jeans", itemType: "black jeans", color: "#111827" },
  { category: "lower_body", subcategory: "pants", itemType: "linen pants", color: "#d6d3d1" },
  { category: "dress", subcategory: "dress", itemType: "slip dress", color: "#be185d" },
  { category: "shoes", subcategory: "shoes", itemType: "canvas sneakers", color: "#dc2626" },
  { category: "accessories", subcategory: "bags", itemType: "shoulder bag", color: "#a16207" },
];

/** The schema from pipeline/db.py (the one source of truth), as in tests/helpers/tempData.ts. */
function pipelineSchema(): string {
  const src = fs.readFileSync(path.join(CLOSET_AGENT, "pipeline", "db.py"), "utf8");
  const m = src.match(/SCHEMA = """([\s\S]*?)"""/);
  if (!m) throw new Error("seed: SCHEMA not found in pipeline/db.py");
  return m[1];
}

fs.rmSync(DATA_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(DATA_DIR, "outfits"), { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, "closet.db"));
db.exec(pipelineSchema());
const insert = db.prepare(
  "INSERT INTO items (image_path, folder_category, folder_subcategory, category, subcategory, tags) VALUES (?, ?, ?, ?, ?, ?)",
);

const OUTFIT_DAY = "2026-11-10";
const wornIds: number[] = [];
for (const [i, it] of ITEMS.entries()) {
  const folderSub = it.folder ?? it.subcategory;
  const folder = folderSub === it.category ? it.category : `${it.category}/${folderSub}`;
  const imagePath = `wardrobe/${folder}/item-${i + 1}.png`;
  fs.mkdirSync(path.join(DATA_DIR, "wardrobe", folder), { recursive: true });
  await sharp({ create: { width: 200, height: 200, channels: 3, background: it.color } })
    .png()
    .toFile(path.join(DATA_DIR, imagePath));
  const tags = {
    category: it.category,
    subcategory: it.subcategory,
    item_type: it.itemType,
    colors: ["black"],
    pattern: "solid",
    warmth: 2,
    description: "",
  };
  const { lastInsertRowid } = insert.run(imagePath, it.category, folderSub, it.category, it.subcategory, JSON.stringify(tags));
  if (it.worn) wornIds.push(Number(lastInsertRowid));
}

// One outfit, so wear history shows "Worn 1× · last Nov 10" on the worn items.
const outfitPhoto = "outfits/seed-outfit.jpg";
await sharp({ create: { width: 200, height: 300, channels: 3, background: "#e5e7eb" } })
  .jpeg()
  .toFile(path.join(DATA_DIR, outfitPhoto));
const outfitId = Number(
  db.prepare("INSERT INTO outfits (photo_path, worn_on) VALUES (?, ?)").run(outfitPhoto, OUTFIT_DAY).lastInsertRowid,
);
const link = db.prepare("INSERT INTO outfit_items (outfit_id, item_id) VALUES (?, ?)");
for (const id of wornIds) link.run(outfitId, id);

const { n } = db.prepare("SELECT COUNT(*) AS n FROM items").get() as { n: number };
db.close();
console.log(`seed: ${n} items, 1 outfit in ${DATA_DIR}`);
