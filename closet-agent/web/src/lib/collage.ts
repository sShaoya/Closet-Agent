// Outfit collage: the photo (cropped to the person) on the left, the worn items on the right, same height.
// Items-only collage (a recommended outfit): just the item grid.
import sharp, { type OverlayOptions } from "sharp";
import { fileStore } from "@/lib/storage";
import type { Item } from "@/lib/types";
import { wardrobeKey } from "@/lib/wardrobe";

// Collage order (filled column by column): clothes in the first column, then accessories above shoes,
// so the bag sits at body height and shoes at the bottom.
const COLLAGE_RANK: Record<string, number> = { upper_body: 0, dress: 1, lower_body: 2, accessories: 3, shoes: 4 };
const UNKNOWN_RANK = 3.5; // categories not listed: between clothes and shoes

/** Items in collage order (see COLLAGE_RANK); a new array. */
export function sortForCollage(items: Item[]): Item[] {
  const rank = (i: Item) => COLLAGE_RANK[i.category] ?? UNKNOWN_RANK;
  return [...items].sort((a, b) => rank(a) - rank(b));
}

/** Pick the balanced layout: outfit photo and item grid share one height; the grid uses square cells
 * (rows fill that height exactly). Tries 1-3 item columns and keeps the best score within MAX_W x MAX_H:
 * total area x balance, where balance = how close the photo's area and the items' area are (1 = equal),
 * so neither the photo nor the items end up tiny. */
export function collageLayout(photoAspect: number, n: number) {
  const MAX_W = 1200,
    MAX_H = 1500,
    PAD = 40,
    GAP = 40;
  let best: { cols: number; rows: number; h: number; score: number } | null = null;
  for (let cols = 1; cols <= Math.min(3, n); cols++) {
    const rows = Math.ceil(n / cols);
    // width used = photoAspect*h + GAP + cols*(h/rows), must fit MAX_W - 2*PAD; height h must fit MAX_H - 2*PAD
    const h = Math.min(MAX_H - 2 * PAD, (MAX_W - 2 * PAD - GAP) / (photoAspect + cols / rows));
    const photoArea = photoAspect * h * h,
      itemsArea = n * (h / rows) ** 2;
    const balance = Math.min(photoArea, itemsArea) / Math.max(photoArea, itemsArea);
    const score = (photoArea + itemsArea) * balance;
    if (!best || score > best.score) best = { cols, rows, h, score };
  }
  const { cols, rows } = best!;
  const h = Math.floor(best!.h);
  const cell = Math.floor(h / rows);
  const photoW = Math.round(photoAspect * h);
  return {
    PAD,
    cols,
    rows,
    cell,
    photoW,
    photoH: h,
    gridX: PAD + photoW + GAP,
    width: PAD + photoW + GAP + cols * cell + PAD,
    height: PAD + h + PAD,
  };
}

/** White canvas: outfit photo on the left, items on the right, both at the same height (see collageLayout). */
export async function makeCollage(photo: Buffer, items: Item[]): Promise<Buffer> {
  const meta = await sharp(photo).metadata();
  const L = collageLayout((meta.width ?? 3) / (meta.height ?? 4), items.length);

  const layers: OverlayOptions[] = [];
  // Raw pixels, so the photo is saved as a JPEG only once, below: a plain .toBuffer() would re-save it as a JPEG
  // (quality 80) when the photo is a JPEG, and each save loses detail (#9)
  const person = await sharp(photo)
    .resize({ width: L.photoW, height: L.photoH, fit: "cover" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  layers.push({ input: person.data, raw: person.info, left: L.PAD, top: L.PAD });

  layers.push(...(await itemLayers(items, { left: L.gridX, top: L.PAD, rows: L.rows, cell: L.cell })));
  return sharp({ create: { width: L.width, height: L.height, channels: 3, background: "#ffffff" } })
    .composite(layers)
    .jpeg({ quality: 88 })
    .toBuffer();
}

/** A grid's position and size: top-left corner, rows per column and square cell size (px). */
type Grid = { left: number; top: number; rows: number; cell: number };

/** One layer per item, filling the grid top-to-bottom, then the next column; a last column with fewer items is
 * centred. */
async function itemLayers(items: Item[], g: Grid): Promise<OverlayOptions[]> {
  const layers: OverlayOptions[] = [];
  for (const [i, item] of items.entries()) {
    const col = Math.floor(i / g.rows),
      row = i % g.rows;
    const inCol = Math.min(g.rows, items.length - col * g.rows);
    const colTop = g.top + Math.floor(((g.rows - inCol) * g.cell) / 2);
    const inset = Math.round(g.cell * 0.06); // breathing room around each item
    const original = await fileStore().get(wardrobeKey(item));
    if (!original) throw new Error(`photo missing: ${wardrobeKey(item)}`);
    const pic = await sharp(original)
      .rotate()
      .flatten({ background: "#ffffff" })
      .trim({ threshold: 10 }) // cut white borders so items fill their cell
      .resize({ width: g.cell - 2 * inset, height: g.cell - 2 * inset, fit: "inside" })
      .toBuffer({ resolveWithObject: true });
    layers.push({
      input: pic.data,
      left: g.left + col * g.cell + Math.floor((g.cell - pic.info.width) / 2),
      top: colTop + row * g.cell + Math.floor((g.cell - pic.info.height) / 2),
    });
  }
  return layers;
}

/** White canvas with only the items (in collage order), up to 3 columns, within 1200 x 1500. */
export async function makeItemsCollage(items: Item[]): Promise<Buffer> {
  const PAD = 40,
    MAX_W = 1200,
    MAX_H = 1500,
    MAX_CELL = 360;
  const cols = Math.min(3, Math.max(1, Math.ceil(items.length / 2)));
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const cell = Math.floor(Math.min(MAX_CELL, (MAX_W - 2 * PAD) / cols, (MAX_H - 2 * PAD) / rows));
  const layers = await itemLayers(sortForCollage(items), { left: PAD, top: PAD, rows, cell });
  return sharp({ create: { width: 2 * PAD + cols * cell, height: 2 * PAD + rows * cell, channels: 3, background: "#ffffff" } })
    .composite(layers)
    .jpeg({ quality: 88 })
    .toBuffer();
}
