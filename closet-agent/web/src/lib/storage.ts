// Photo files on disk: item photos, saved outfit photos + collages, outfit drafts, and recommendation collages.
// (Records about them live in the database: lib/db/.)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dataFile, OUTFITS_DIR, RECOMMENDATIONS_DIR } from "@/lib/paths";
import type { Item } from "@/lib/types";

/** Absolute path of an item's original photo. */
export function photoFile(item: Item): string {
  return dataFile(item.imagePath);
}

/** Write an outfit photo (+ collage) under database/outfits/. Returns their paths relative to DATA_DIR. */
export function writeOutfitFiles(o: { photo: Buffer; collage: Buffer | null; wornOn: string }) {
  fs.mkdirSync(OUTFITS_DIR, { recursive: true });
  const stem = `${o.wornOn}-${Date.now().toString(36)}`;
  const photoPath = `outfits/${stem}.jpg`;
  const collagePath = o.collage ? `outfits/${stem}-collage.jpg` : null;
  fs.writeFileSync(dataFile(photoPath), o.photo);
  if (o.collage && collagePath) fs.writeFileSync(dataFile(collagePath), o.collage);
  return { photoPath, collagePath };
}

// ---------- outfit drafts: photo kept between "analyze" and "finalize" while the user reviews ----------
const DRAFTS_DIR = path.join(OUTFITS_DIR, "drafts");
const DRAFT_ID = /^[a-z0-9-]{8,40}$/; // ids come back from the browser: never let them form a path
/** A draft older than this (by its file's modified time) is expired: it can't be saved, and it gets deleted. */
export const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function saveDraft(photo: Buffer, meta: unknown): string {
  fs.mkdirSync(DRAFTS_DIR, { recursive: true });
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  fs.writeFileSync(path.join(DRAFTS_DIR, `${id}.jpg`), photo);
  fs.writeFileSync(path.join(DRAFTS_DIR, `${id}.json`), JSON.stringify(meta));
  return id;
}

/** The draft's photo and metadata, or undefined if it is missing or expired. */
export function loadDraft(id: string, now = Date.now()): { photo: Buffer; meta: unknown } | undefined {
  if (!DRAFT_ID.test(id)) return undefined;
  try {
    if (now - fs.statSync(path.join(DRAFTS_DIR, `${id}.jpg`)).mtimeMs > DRAFT_MAX_AGE_MS) return undefined;
    return {
      photo: fs.readFileSync(path.join(DRAFTS_DIR, `${id}.jpg`)),
      meta: JSON.parse(fs.readFileSync(path.join(DRAFTS_DIR, `${id}.json`), "utf8")),
    };
  } catch {
    return undefined;
  }
}

/** Delete every draft file older than DRAFT_MAX_AGE_MS. Never throws: a failed clean-up is only logged. */
export function deleteOldDrafts(now = Date.now()) {
  try {
    if (!fs.existsSync(DRAFTS_DIR)) return;
    for (const name of fs.readdirSync(DRAFTS_DIR)) {
      const file = path.join(DRAFTS_DIR, name);
      try {
        const stat = fs.statSync(file);
        if (stat.isFile() && now - stat.mtimeMs > DRAFT_MAX_AGE_MS) fs.rmSync(file, { force: true });
      } catch (e) {
        console.error("could not delete old draft:", file, e);
      }
    }
  } catch (e) {
    console.error("could not clean up old drafts:", e);
  }
}

export function deleteDraft(id: string) {
  if (!DRAFT_ID.test(id)) return;
  for (const ext of [".jpg", ".json"]) fs.rmSync(path.join(DRAFTS_DIR, id + ext), { force: true });
}

// ---------- recommendation collages: suggestions only, not outfits (no database record) ----------
const RECOMMENDATION_FILE = /^\d{4}-\d{2}-\d{2}-[0-9a-f]{8}\.jpg$/; // names come back from the browser

/** Save a recommended outfit's collage; returns its file name ("<date>-<8 hex>.jpg"). */
export function saveRecommendationCollage(jpeg: Buffer, date: string): string {
  fs.mkdirSync(RECOMMENDATIONS_DIR, { recursive: true });
  const name = `${date}-${crypto.randomBytes(4).toString("hex")}.jpg`;
  fs.writeFileSync(path.join(RECOMMENDATIONS_DIR, name), jpeg);
  return name;
}

/** Absolute path of a recommendation collage, or undefined if `name` isn't a valid collage name. */
export function recommendationFile(name: string): string | undefined {
  return RECOMMENDATION_FILE.test(name) ? path.join(RECOMMENDATIONS_DIR, name) : undefined;
}
