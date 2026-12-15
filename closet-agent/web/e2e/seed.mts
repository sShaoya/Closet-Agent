// Fake data for the e2e tests: rebuilds closet-agent/.e2e/data (or $CLOSET_DATA_DIR) from scratch.
// Never touches the real database/. Run: node e2e/seed.mts (Playwright's webServer runs it before `next build`).
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { ITEMS, OUTFITS } from "./fixtures.mts";

const CLOSET_AGENT = path.resolve(import.meta.dirname, "..", "..");
const DATA_DIR = path.resolve(process.env.CLOSET_DATA_DIR ?? path.join(CLOSET_AGENT, ".e2e", "data"));
if (DATA_DIR === path.join(CLOSET_AGENT, "database")) throw new Error("seed: refusing to overwrite the real database/");

fs.rmSync(DATA_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(DATA_DIR, "outfits"), { recursive: true });
// The same local database the app opens (lib/db/connection.ts): PGlite in <data>/pglite, schema from pipeline/schema.sql.
const db = new PGlite(path.join(DATA_DIR, "pglite"));
await db.exec(fs.readFileSync(path.join(CLOSET_AGENT, "pipeline", "schema.sql"), "utf8"));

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
  const { rows } = await db.query<{ id: number }>(
    "INSERT INTO items (image_path, folder_category, folder_subcategory, category, subcategory, tags) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    [imagePath, it.category, folderSub, it.category, it.subcategory, JSON.stringify(tags)],
  );
  idByType.set(it.itemType, rows[0].id);
}

// The outfits from fixtures.ts (dates relative to today), each with a plain placeholder photo.
for (const [i, o] of OUTFITS.entries()) {
  const photo = `outfits/seed-outfit-${i + 1}.jpg`;
  await sharp({ create: { width: 200, height: 300, channels: 3, background: "#e5e7eb" } })
    .jpeg()
    .toFile(path.join(DATA_DIR, photo));
  const { rows } = await db.query<{ id: number }>("INSERT INTO outfits (photo_path, worn_on) VALUES ($1, $2) RETURNING id", [
    photo,
    o.wornOn,
  ]);
  for (const it of o.items) {
    const id = idByType.get(it);
    if (id === undefined) throw new Error(`seed: outfit item "${it}" is not in ITEMS`);
    await db.query("INSERT INTO outfit_items (outfit_id, item_id) VALUES ($1, $2)", [rows[0].id, id]);
  }
}

const { rows } = await db.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM items");
const n = rows[0].n;
await db.close();
console.log(`seed: ${n} items, ${OUTFITS.length} outfits in ${DATA_DIR}`);
