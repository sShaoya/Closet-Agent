import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { resizedImage, snapWidth } from "@/lib/photos";
import { localStore } from "@/lib/storage/local";
import { makeItem } from "./helpers/tempData";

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

describe("resizedPhoto cache folder", () => {
  it("writes into CLOSET_CACHE_DIR when it is set, not into web/.cache/photos", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "closet-photos-"));
    const item = makeItem(999_001, "shoes", "shoes");
    fs.mkdirSync(path.dirname(path.join(dir, item.imagePath)), { recursive: true });
    await sharp({ create: { width: 50, height: 50, channels: 3, background: "red" } })
      .png()
      .toFile(path.join(dir, item.imagePath));
    const cache = path.join(dir, "cache");
    const realCacheFile = path.join(process.cwd(), ".cache", "photos", `${item.id}-160.webp`);

    vi.stubEnv("CLOSET_DATA_DIR", dir);
    vi.stubEnv("CLOSET_CACHE_DIR", cache);
    vi.resetModules(); // paths.ts and photos.ts read the env when they load
    try {
      const { resizedPhoto } = await import("@/lib/photos");
      await resizedPhoto(item, 100);
      expect(fs.readdirSync(cache)).toEqual([`${item.id}-160.webp`]);
      expect(fs.existsSync(realCacheFile)).toBe(false);
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});
