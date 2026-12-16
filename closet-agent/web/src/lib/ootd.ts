// Outfit of the day (OOTD): photo -> worn items -> suggested wardrobe matches -> user review -> collage.
//
// analyzeOotd (step 1, before the user reviews): Claude checks the photo and lists the worn pieces, then
//   matches each one against photos of similar wardrobe items (lib/llm/outfit.ts). The photo is kept as a
//   draft while the user confirms, changes, removes or adds items. Before anything else, drafts older than
//   24 hours are deleted (lazy clean-up: there is no timer).
// finalizeOotd (step 2, after the user confirms): crop the photo to the person (lib/cutout.ts, local model),
//   make the collage of the confirmed items (lib/collage.ts), save the outfit.
import sharp from "sharp";
import { makeCollage, sortForCollage } from "@/lib/collage";
import { cropToPerson } from "@/lib/cutout";
import { getItem, listItems } from "@/lib/db/items";
import { insertOutfit } from "@/lib/db/outfits";
import { OOTD_MODEL } from "@/lib/llm/client";
import { analyzeOutfit, matchItem } from "@/lib/llm/outfit";
import { NOT_AN_OUTFIT_FALLBACK } from "@/lib/llm/prompts/outfit";
import { candidatesFor } from "@/lib/matching";
import { OUTFIT_PHOTO_MAX_PX } from "@/lib/shrinkPhoto";
import { deleteDraft, deleteOldDrafts, loadDraft, saveDraft, writeOutfitFiles } from "@/lib/storage";
import type { Item, SuggestedPiece } from "@/lib/types";
import { itemSummary, taxonomy, wardrobeTypes } from "@/lib/wardrobe";

export type AnalyzeResult = { isOutfit: false; message: string } | { isOutfit: true; draftId: string; pieces: SuggestedPiece[] };
export type FinalizeResult = { isSaved: false; message: string } | { isSaved: true; outfitId: number; items: Item[] };

/** The photo as an upright JPEG of at most OUTFIT_PHOTO_MAX_PX (larger only costs tokens). The app's own upload
 * already is one (lib/shrinkPhoto.ts): keep it as it is, since each JPEG save loses detail (#9). */
async function normalisePhoto(upload: Buffer): Promise<Buffer> {
  const { format, width = Infinity, height = Infinity, orientation = 1 } = await sharp(upload).metadata();
  if (format === "jpeg" && orientation === 1 && Math.max(width, height) <= OUTFIT_PHOTO_MAX_PX) return upload;
  return sharp(upload)
    .rotate()
    .resize({ width: OUTFIT_PHOTO_MAX_PX, height: OUTFIT_PHOTO_MAX_PX, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer();
}

/** Step 1: check the photo, list the worn items and suggest a wardrobe match for each. */
export async function analyzeOotd(upload: Buffer): Promise<AnalyzeResult> {
  await deleteOldDrafts();
  const photo = await normalisePhoto(upload);

  const analysis = await analyzeOutfit(photo, wardrobeTypes(await taxonomy()));
  if (!analysis.is_outfit_photo) return { isOutfit: false, message: analysis.message_if_not || NOT_AN_OUTFIT_FALLBACK };

  const wardrobe = await listItems();
  const candidates = analysis.items.map((worn) => candidatesFor(worn, wardrobe));
  const results = await Promise.all(analysis.items.map((worn, i) => matchItem(photo, worn, candidates[i])));
  const seen = new Set<number>();
  const pieces: SuggestedPiece[] = analysis.items.map((worn, i) => {
    const item = results[i].item && !seen.has(results[i].item.id) ? results[i].item : null; // one item, one match
    if (item) seen.add(item.id);
    return {
      detected: { type: worn.type, itemType: worn.item_type },
      suggestion: item && itemSummary(item),
      confidence: results[i].confidence ?? null,
      alternatives: candidates[i].map(itemSummary),
    };
  });
  const draftId = await saveDraft(photo, {
    model: OOTD_MODEL,
    detected: analysis.items,
    suggestions: pieces.map((p) => p.suggestion?.id ?? null),
  });
  return { isOutfit: true, draftId, pieces };
}

/** Step 2: the user confirmed `itemIds`; make the collage and save the outfit. */
export async function finalizeOotd(draftId: string, itemIds: number[], wornOn: string): Promise<FinalizeResult> {
  const draft = await loadDraft(draftId);
  if (!draft) return { isSaved: false, message: "This outfit photo has expired. Please send it again." };
  const items = sortForCollage((await Promise.all([...new Set(itemIds)].map(getItem))).flatMap((item) => item ?? []));
  if (items.length === 0) return { isSaved: false, message: "Pick at least one item for the collage." };

  // Photo cropped to the person for the collage; the saved outfit photo stays the original.
  const person = (await cropToPerson(draft.photo).catch((e) => (console.error("crop failed:", e), null))) ?? draft.photo;
  const collage = await makeCollage(person, items);
  const files = await writeOutfitFiles({ photo: draft.photo, collage, wornOn });
  const outfitId = await insertOutfit({
    ...files,
    wornOn,
    tags: { ...(draft.meta as object), confirmed: items.map((i) => i.id) }, // keeps Claude's suggestions vs. your final picks
    itemIds: items.map((i) => i.id),
  });
  await deleteDraft(draftId);
  return { isSaved: true, outfitId, items };
}
