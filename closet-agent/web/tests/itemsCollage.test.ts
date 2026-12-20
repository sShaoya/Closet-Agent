// The items-only collage for a recommended outfit (no outfit photo), on a temporary data folder with real photo files.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { makeDataDir, makeItem } from "./helpers/tempData";
import { wardrobeKey } from "@/lib/wardrobe";

const dir = makeDataDir();
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
const { makeItemsCollage } = await import("@/lib/collage");

/** An in-memory item whose photo file exists: a coloured square. */
async function itemWithPhoto(id: number, category: string) {
  const item = makeItem(id, category, category);
  const file = path.join(dir, wardrobeKey(item));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width: 80, height: 120, channels: 3, background: "#336699" } })
    .png()
    .toFile(file);
  return item;
}

describe("makeItemsCollage", () => {
  for (const n of [1, 4, 7]) {
    it(`makes a JPEG on a white canvas that fits 1200 x 1500 (${n} items)`, async () => {
      const items = await Promise.all(Array.from({ length: n }, (_, i) => itemWithPhoto(100 * n + i, "upper_body")));
      const jpeg = await makeItemsCollage(items);
      const meta = await sharp(jpeg).metadata();
      expect(meta.format).toBe("jpeg");
      expect(meta.width).toBeLessThanOrEqual(1200);
      expect(meta.height).toBeLessThanOrEqual(1500);
      const { data } = await sharp(jpeg)
        .extract({ left: 0, top: 0, width: 1, height: 1 })
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect([...data].every((v) => v > 245)).toBe(true); // white corner: no photo column on the left
    });
  }
});
