// Resized copies of photos (originals are up to several MB), cached on the local disk as WebP.
// Item photos: /api/photos (browser) and the outfit matcher (photos sent to Claude).
// Outfit photos: /api/outfits/:id/photo (calendar thumbnails).
// Originals are read through the file store (local folder, or Supabase Storage in the cloud).
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { type FileStore, fileStore } from "@/lib/storage";
import { OUTFIT_PHOTO_MAX_PX } from "@/lib/shrinkPhoto";
import type { Item, Outfit } from "@/lib/types";
import { photoVersion, wardrobeKey } from "@/lib/wardrobe";

// CLOSET_CACHE_DIR lets the e2e tests keep their fake photos out of the real cache (file names are item ids).
const CACHE_DIR = process.env.CLOSET_CACHE_DIR ?? path.join(process.cwd(), ".cache", "photos");
export const PHOTO_WIDTHS = [160, 320, 480, 800, 1200];

/** The cached size to use for a requested width (snapping keeps the cache small). */
export function snapWidth(width: number): number {
  return PHOTO_WIDTHS.find((x) => x >= width) ?? PHOTO_WIDTHS.at(-1)!;
}

/** WebP of the stored file `key`, at most `width` px on its longest side, transparent areas made white. Cached as
 * `<cacheKey>-<w>.webp` and rebuilt when the original is newer. Throws if the original is missing. */
export async function resizedImage(
  key: string,
  cacheKey: string,
  width: number,
  cacheDir: string = CACHE_DIR,
  store: FileStore = fileStore(),
): Promise<Buffer> {
  const w = snapWidth(width);
  const cached = path.join(cacheDir, `${cacheKey}-${w}.webp`);
  const [version, c] = await Promise.all([store.version(key), fs.stat(cached).catch(() => null)]);
  if (c && version !== undefined && c.mtimeMs >= version) return fs.readFile(cached);
  const original = await store.get(key);
  if (!original) throw new Error(`photo missing: ${key}`);
  const body = await sharp(original)
    .rotate() // respect EXIF orientation
    .resize({ width: w, height: w, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .webp({ quality: 80 })
    .toBuffer();
  await fs.mkdir(cacheDir, { recursive: true });
  await fs.writeFile(cached, body);
  return body;
}

/** The cached copy is named after the photo's version (`138-<version>-480.webp`): a replaced photo gets new files,
 * which also covers Supabase, whose stored photos have no version the cache could compare. */
export function resizedPhoto(item: Item, width: number): Promise<Buffer> {
  const v = photoVersion(item);
  return resizedImage(wardrobeKey(item), v ? `${item.id}-${v}` : String(item.id), width);
}

export function resizedOutfitPhoto(outfit: Outfit, width: number): Promise<Buffer> {
  return resizedImage(outfit.photoPath, `outfit-${outfit.id}`, width);
}

/** The photo as an upright JPEG of at most OUTFIT_PHOTO_MAX_PX (larger only costs tokens). The app's own upload
 * already is one (lib/shrinkPhoto.ts): keep it as it is, since each JPEG save loses detail (#9). */
export async function normaliseOutfitPhoto(upload: Buffer): Promise<Buffer> {
  const { format, width = Infinity, height = Infinity, orientation = 1 } = await sharp(upload).metadata();
  if (format === "jpeg" && orientation === 1 && Math.max(width, height) <= OUTFIT_PHOTO_MAX_PX) return upload;
  return sharp(upload)
    .rotate()
    .resize({ width: OUTFIT_PHOTO_MAX_PX, height: OUTFIT_PHOTO_MAX_PX, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
}
