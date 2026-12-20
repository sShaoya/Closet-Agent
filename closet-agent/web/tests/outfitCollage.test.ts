// makeCollage must save the outfit photo as a JPEG only once, in the final collage (#9: the person was blurry
// because the resized photo was re-saved as a JPEG before going into the collage). Temporary data folder.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { makeDataDir, makeItem } from "./helpers/tempData";
import { wardrobeKey } from "@/lib/wardrobe";

const dir = makeDataDir();
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
const { collageLayout, makeCollage } = await import("@/lib/collage");

async function itemWithPhoto(id: number) {
  const item = makeItem(id, "upper_body", "coat");
  const file = path.join(dir, wardrobeKey(item));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width: 80, height: 80, channels: 3, background: "#336699" } })
    .png()
    .toFile(file);
  return item;
}

/** A JPEG full of fine detail (random noise), like the texture of clothes: extra JPEG saves would change it. */
async function detailedJpeg(width: number, height: number): Promise<Buffer> {
  const noise = Buffer.alloc(width * height * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.floor(Math.random() * 256);
  return sharp(noise, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 88 })
    .toBuffer();
}

describe("makeCollage", () => {
  it("puts the photo in with one JPEG save: the person matches a single-save reference", async () => {
    const photo = await detailedJpeg(300, 400);
    const items = await Promise.all([1, 2].map(itemWithPhoto));
    const collage = await makeCollage(photo, items);

    // Reference: the photo resized once, kept as pixels, placed on the white canvas, saved once.
    const L = collageLayout(300 / 400, items.length);
    const person = await sharp(photo)
      .resize({ width: L.photoW, height: L.photoH, fit: "cover" })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const reference = await sharp({ create: { width: L.width, height: L.height, channels: 3, background: "#ffffff" } })
      .composite([{ input: person.data, raw: person.info, left: L.PAD, top: L.PAD }])
      .jpeg({ quality: 88 })
      .toBuffer();

    const region = { left: L.PAD, top: L.PAD, width: L.photoW, height: L.photoH };
    const got = await sharp(collage).extract(region).raw().toBuffer();
    const want = await sharp(reference).extract(region).raw().toBuffer();
    expect(got.equals(want)).toBe(true);
  });
});
