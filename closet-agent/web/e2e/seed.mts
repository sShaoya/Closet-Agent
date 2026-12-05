// Fake data for the e2e tests: rebuilds closet-agent/.e2e/data (or $CLOSET_DATA_DIR) from scratch.
// Never touches the real database/. Run: node e2e/seed.mts (Playwright's webServer runs it before `next build`).
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import sharp from "sharp";

const CLOSET_AGENT = path.resolve(import.meta.dirname, "..", "..");
const DATA_DIR = path.resolve(process.env.CLOSET_DATA_DIR ?? path.join(CLOSET_AGENT, ".e2e", "data"));
if (DATA_DIR === path.join(CLOSET_AGENT, "database")) throw new Error("seed: refusing to overwrite the real database/");

// One item per category, plus a second upper-body item so Upper body has two subcategory tiles.
// Flat categories (dress, shoes) have no subfolder, like the real wardrobe.
const ITEMS = [
  { category: "upper_body", subcategory: "coat", itemType: "wool coat", color: "#4b5563" },
  { category: "upper_body", subcategory: "t-shirt", itemType: "white t-shirt", color: "#f5f5f5" },
  { category: "lower_body", subcategory: "jeans", itemType: "straight-leg jeans", color: "#1e3a8a" },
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

for (const [i, it] of ITEMS.entries()) {
  const folder = it.subcategory === it.category ? it.category : `${it.category}/${it.subcategory}`;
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
  insert.run(imagePath, it.category, it.subcategory, it.category, it.subcategory, JSON.stringify(tags));
}

const { n } = db.prepare("SELECT COUNT(*) AS n FROM items").get() as { n: number };
db.close();
console.log(`seed: ${n} items, 0 outfits in ${DATA_DIR}`);
