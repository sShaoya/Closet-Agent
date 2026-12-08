// Fake data for the e2e tests: rebuilds closet-agent/.e2e/data (or $CLOSET_DATA_DIR) from scratch.
// Never touches the real database/. Run: node e2e/seed.mts (Playwright's webServer runs it before `next build`).
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import sharp from "sharp";
import { ITEMS, OUTFITS } from "./fixtures.mts";

const CLOSET_AGENT = path.resolve(import.meta.dirname, "..", "..");
const DATA_DIR = path.resolve(process.env.CLOSET_DATA_DIR ?? path.join(CLOSET_AGENT, ".e2e", "data"));
if (DATA_DIR === path.join(CLOSET_AGENT, "database")) throw new Error("seed: refusing to overwrite the real database/");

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

const idByType = new Map<string, number>();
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
  idByType.set(it.itemType, Number(lastInsertRowid));
}

// The outfits from fixtures.ts (dates relative to today), each with a plain placeholder photo.
const insertOutfit = db.prepare("INSERT INTO outfits (photo_path, worn_on) VALUES (?, ?)");
const link = db.prepare("INSERT INTO outfit_items (outfit_id, item_id) VALUES (?, ?)");
for (const [i, o] of OUTFITS.entries()) {
  const photo = `outfits/seed-outfit-${i + 1}.jpg`;
  await sharp({ create: { width: 200, height: 300, channels: 3, background: "#e5e7eb" } })
    .jpeg()
    .toFile(path.join(DATA_DIR, photo));
  const outfitId = Number(insertOutfit.run(photo, o.wornOn).lastInsertRowid);
  for (const it of o.items) {
    const id = idByType.get(it);
    if (id === undefined) throw new Error(`seed: outfit item "${it}" is not in ITEMS`);
    link.run(outfitId, id);
  }
}

const { n } = db.prepare("SELECT COUNT(*) AS n FROM items").get() as { n: number };
db.close();
console.log(`seed: ${n} items, ${OUTFITS.length} outfits in ${DATA_DIR}`);
