// Photo files: item photos, saved outfit photos + collages, outfit drafts, and recommendation collages.
// Stored by key (a relative path) in the local data folder, or in Supabase Storage in the cloud (see fileStore()).
// (Records about them live in the database: lib/db/.)
import crypto from "node:crypto";
import { isCloud } from "@/lib/cloudConfig";
import { DATA_DIR } from "@/lib/paths";
import { localStore } from "@/lib/storage/local";
import { supabaseStore } from "@/lib/storage/supabase";
import type { FileStore } from "@/lib/storage/types";

export type { FileStore } from "@/lib/storage/types";

/** The store this app uses: Supabase Storage in the cloud (CLOSET_CLOUD=1), the local data folder otherwise. */
export function fileStore(): FileStore {
  if (isCloud()) {
    return supabaseStore({ url: process.env.SUPABASE_URL ?? "", serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "" });
  }
  return localStore(DATA_DIR);
}

/** Write an outfit photo (+ collage) under outfits/. Returns their keys. */
export async function writeOutfitFiles(o: { photo: Buffer; collage: Buffer | null; wornOn: string }) {
  const store = fileStore();
  const stem = `${o.wornOn}-${Date.now().toString(36)}`;
  const photoPath = `outfits/${stem}.jpg`;
  const collagePath = o.collage ? `outfits/${stem}-collage.jpg` : null;
  await store.put(photoPath, o.photo, "image/jpeg");
  if (o.collage && collagePath) await store.put(collagePath, o.collage, "image/jpeg");
  return { photoPath, collagePath };
}

// ---------- outfit drafts: photo kept between "analyze" and "finalize" while the user reviews ----------
const DRAFTS = "outfits/drafts/";
const DRAFT_ID = /^[a-z0-9-]{8,40}$/; // ids come back from the browser: never let them form a path
/** A draft older than this (by the createdAt saved with it) is expired: it can't be saved, and it gets deleted. */
export const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
type DraftFile = { createdAt: number; meta: unknown };

export async function saveDraft(photo: Buffer, meta: unknown, now = Date.now()): Promise<string> {
  const store = fileStore();
  const id = `${now.toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
  await store.put(`${DRAFTS}${id}.jpg`, photo, "image/jpeg");
  await store.put(
    `${DRAFTS}${id}.json`,
    Buffer.from(JSON.stringify({ createdAt: now, meta } satisfies DraftFile)),
    "application/json",
  );
  return id;
}

async function readDraftFile(store: FileStore, key: string): Promise<DraftFile | undefined> {
  const raw = await store.get(key);
  if (!raw) return undefined;
  const parsed = JSON.parse(raw.toString("utf8")) as Partial<DraftFile>;
  return typeof parsed.createdAt === "number" ? { createdAt: parsed.createdAt, meta: parsed.meta } : undefined;
}

const isExpired = (d: DraftFile | undefined, now: number) => !d || now - d.createdAt > DRAFT_MAX_AGE_MS;

/** The draft's photo and metadata, or undefined if it is missing or expired. */
export async function loadDraft(id: string, now = Date.now()): Promise<{ photo: Buffer; meta: unknown } | undefined> {
  if (!DRAFT_ID.test(id)) return undefined;
  try {
    const store = fileStore();
    const draft = await readDraftFile(store, `${DRAFTS}${id}.json`);
    if (isExpired(draft, now)) return undefined;
    const photo = await store.get(`${DRAFTS}${id}.jpg`);
    return photo && { photo, meta: draft!.meta };
  } catch {
    return undefined;
  }
}

/** Delete every draft older than DRAFT_MAX_AGE_MS (or unreadable). Never throws: a failed clean-up is only logged. */
export async function deleteOldDrafts(now = Date.now()): Promise<void> {
  try {
    const store = fileStore();
    for (const key of await store.list(DRAFTS)) {
      if (!key.endsWith(".json")) continue;
      try {
        const draft = await readDraftFile(store, key).catch(() => undefined);
        if (!isExpired(draft, now)) continue;
        const id = key.slice(DRAFTS.length, -".json".length);
        await store.remove(`${DRAFTS}${id}.jpg`);
        await store.remove(key);
      } catch (e) {
        console.error("could not delete old draft:", key, e);
      }
    }
  } catch (e) {
    console.error("could not clean up old drafts:", e);
  }
}

export async function deleteDraft(id: string): Promise<void> {
  if (!DRAFT_ID.test(id)) return;
  const store = fileStore();
  for (const ext of [".jpg", ".json"]) await store.remove(`${DRAFTS}${id}${ext}`);
}

// ---------- recommendation collages: suggestions only, not outfits (no database record) ----------
const RECOMMENDATION_FILE = /^\d{4}-\d{2}-\d{2}-[0-9a-f]{8}\.jpg$/; // names come back from the browser

/** Save a recommended outfit's collage; returns its file name ("<date>-<8 hex>.jpg"). */
export async function saveRecommendationCollage(jpeg: Buffer, date: string): Promise<string> {
  const name = `${date}-${crypto.randomBytes(4).toString("hex")}.jpg`;
  await fileStore().put(`recommendations/${name}`, jpeg, "image/jpeg");
  return name;
}

/** A recommendation collage's bytes, or undefined if `name` isn't a valid collage name or there is no such file. */
export async function readRecommendation(name: string): Promise<Buffer | undefined> {
  return RECOMMENDATION_FILE.test(name) ? fileStore().get(`recommendations/${name}`) : undefined;
}
