import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { resizedImage, snapWidth } from "@/lib/photos";

describe("snapWidth", () => {
  it("rounds up to a cached size, capped at the largest", () => {
    expect(snapWidth(100)).toBe(160);
    expect(snapWidth(320)).toBe(320);
    expect(snapWidth(321)).toBe(480);
    expect(snapWidth(5000)).toBe(1200);
  });
});

describe("resizedImage", () => {
  it("makes a WebP no larger than the snapped width, caches it, and rebuilds when the original changes", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "closet-photos-"));
    const src = path.join(dir, "photo.png");
    await sharp({ create: { width: 900, height: 600, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .png()
      .toFile(src);
    const cache = path.join(dir, "cache");

    const first = await resizedImage(src, "outfit-1", 300, cache);
    const meta = await sharp(first).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["webp", 320, 213]);
    const { data } = await sharp(first).raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBeGreaterThan(240); // transparent -> white
    expect(fs.readdirSync(cache)).toEqual(["outfit-1-320.webp"]);

    fs.writeFileSync(path.join(cache, "outfit-1-320.webp"), "cached"); // served from cache while the original is older
    expect((await resizedImage(src, "outfit-1", 300, cache)).toString()).toBe("cached");
    const later = new Date(Date.now() + 10_000);
    fs.utimesSync(src, later, later); // original edited: rebuilt
    expect((await resizedImage(src, "outfit-1", 300, cache)).toString()).not.toBe("cached");
  });
});
