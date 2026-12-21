import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { normaliseOutfitPhoto, resizedImage, snapWidth } from "@/lib/photos";
import type { FileStore } from "@/lib/storage";
import { localStore } from "@/lib/storage/local";
import { makeItem } from "./helpers/tempData";
import { wardrobeKey } from "@/lib/wardrobe";

describe("snapWidth", () => {
  it("rounds up to a cached size, capped at the largest", () => {
    expect(snapWidth(100)).toBe(160);
    expect(snapWidth(320)).toBe(320);
    expect(snapWidth(321)).toBe(480);
    expect(snapWidth(5000)).toBe(1200);
  });
});

describe("resizedImage", () => {
  it("throws when the original is missing (the route answers 404)", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "closet-photos-"));
    await expect(resizedImage("outfits/none.png", "x", 300, path.join(dir, "cache"), localStore(dir))).rejects.toThrow(/missing/);
  });

  it("makes a WebP no larger than the snapped width, caches it, and rebuilds when the original changes", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "closet-photos-"));
    const store = localStore(dir);
    const src = path.join(dir, "outfits", "photo.png");
    fs.mkdirSync(path.dirname(src));
    await sharp({ create: { width: 900, height: 600, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .png()
      .toFile(src);
    const cache = path.join(dir, "cache");

    const first = await resizedImage("outfits/photo.png", "outfit-1", 300, cache, store);
    const meta = await sharp(first).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["webp", 320, 213]);
    const { data } = await sharp(first).raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBeGreaterThan(240); // transparent -> white
    expect(fs.readdirSync(cache)).toEqual(["outfit-1-320.webp"]);

    fs.writeFileSync(path.join(cache, "outfit-1-320.webp"), "cached"); // served from cache while the original is older
    expect((await resizedImage("outfits/photo.png", "outfit-1", 300, cache, store)).toString()).toBe("cached");
    const later = new Date(Date.now() + 10_000);
    fs.utimesSync(src, later, later); // original edited: rebuilt
    expect((await resizedImage("outfits/photo.png", "outfit-1", 300, cache, store)).toString()).not.toBe("cached");
  });
});

describe("resizedImage per photo version", () => {
  it("builds a new copy for a new version even though the old copy exists and the store never changes its version", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "closet-photos-"));
    const cache = path.join(dir, "cache");
    const png = (background: string) =>
      sharp({ create: { width: 40, height: 40, channels: 3, background } })
        .png()
        .toBuffer();
    let current = await png("red");
    const store = { get: async () => current, version: async () => 0 } as unknown as FileStore; // like Supabase
    const old = await resizedImage("wardrobe/upper_body/coat/c.png", "138-aaaa", 160, cache, store);
    current = await png("navy"); // the import replaced the photo under the same key
    const fresh = await resizedImage("wardrobe/upper_body/coat/c.png", "138-bbbb", 160, cache, store);
    expect(fresh.equals(old)).toBe(false);
    expect(fs.readdirSync(cache).sort()).toEqual(["138-aaaa-160.webp", "138-bbbb-160.webp"]);
  });
});

describe("resizedPhoto cache folder", () => {
  it("writes into CLOSET_CACHE_DIR when it is set, not into web/.cache/photos", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "closet-photos-"));
    const item = makeItem(999_001, "shoes", "shoes");
    fs.mkdirSync(path.dirname(path.join(dir, wardrobeKey(item))), { recursive: true });
    await sharp({ create: { width: 50, height: 50, channels: 3, background: "red" } })
      .png()
      .toFile(path.join(dir, wardrobeKey(item)));
    const cache = path.join(dir, "cache");
    const realCacheFile = path.join(process.cwd(), ".cache", "photos", `${item.id}-160.webp`);

    vi.stubEnv("CLOSET_DATA_DIR", dir);
    vi.stubEnv("CLOSET_CACHE_DIR", cache);
    vi.resetModules(); // paths.ts and photos.ts read the env when they load
    try {
      const { resizedPhoto } = await import("@/lib/photos");
      await resizedPhoto(item, 100);
      expect(fs.readdirSync(cache)).toEqual([`${item.id}-160.webp`]);
      await resizedPhoto({ ...item, checksum: "7b02".padEnd(64, "a") }, 100);
      expect(fs.readdirSync(cache).sort()).toEqual([`${item.id}-160.webp`, `${item.id}-7b02aaaaaaaaaaaa-160.webp`]);
      expect(fs.existsSync(realCacheFile)).toBe(false);
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});

describe("normaliseOutfitPhoto", () => {
  it("keeps an upright JPEG that is small enough exactly as it is (no second JPEG save)", async () => {
    const jpeg = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#888" } }).jpeg().toBuffer();
    expect(await normaliseOutfitPhoto(jpeg)).toBe(jpeg);
  });
  it("makes any other photo an upright JPEG of at most 1568 px", async () => {
    const png = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: "#888" } }).png().toBuffer();
    const meta = await sharp(await normaliseOutfitPhoto(png)).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["jpeg", 1568, 1045]);
  });
});
