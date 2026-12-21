// Claude's two jobs in the outfit photo flow (orchestrated by lib/ootd.ts):
//   analyzeOutfit: is a person wearing an outfit the subject? If yes, list the worn pieces.
//   matchItem: which of these wardrobe photos is this worn piece?
import type { BetaContentBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { askJson, imageBlock } from "@/lib/llm/client";
import { analyzeOutfitPrompt, matchItemPrompt } from "@/lib/llm/prompts/outfit";
import type { JsonSchema } from "@/lib/llm/validate";
import { resizedPhoto } from "@/lib/photos";
import type { Item } from "@/lib/types";
import { COLOR_FAMILIES } from "@/lib/vocab";

export type WornPiece = { type: string; item_type: string; colors: string[]; description: string };
export type Analysis = { is_outfit_photo: boolean; message_if_not: string; items: WornPiece[] };
type MatchResult = { match: string; confidence: "high" | "medium" | "low"; reason: string };

/** `types` = the wardrobe's "category/subcategory" names; Claude must pick one of them per piece. */
export function analysisSchema(types: string[]): JsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    required: ["is_outfit_photo", "message_if_not", "items"],
    properties: {
      is_outfit_photo: { type: "boolean" },
      message_if_not: { type: "string" },
      items: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["type", "item_type", "colors", "description"],
          properties: {
            type: { type: "string", enum: types },
            item_type: { type: "string" },
            colors: { type: "array", items: { type: "string", enum: COLOR_FAMILIES } },
            description: { type: "string" },
          },
        },
      },
    },
  };
}

export function matchSchema(candidates: Item[]): JsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    required: ["match", "confidence", "reason"],
    properties: {
      match: { type: "string", enum: [...candidates.map((c) => String(c.id)), "none"] },
      confidence: { type: "string", enum: ["high", "medium", "low"] },
      reason: { type: "string" },
    },
  };
}

/** `photo`: upright JPEG of the outfit. */
export async function analyzeOutfit(photo: Buffer, types: string[]): Promise<Analysis> {
  const content = [imageBlock(photo, "image/jpeg"), { type: "text" as const, text: analyzeOutfitPrompt(types) }];
  return askJson<Analysis>(content, analysisSchema(types), "medium");
}

/** The candidate that is the worn piece, or null if none clearly is (or Claude isn't confident). `picked` = the id
 * Claude chose, also when its confidence is low (null for "none"): the outfit eval checks whether "low" is often wrong. */
export async function matchItem(
  photo: Buffer,
  worn: WornPiece,
  candidates: Item[],
): Promise<{ item: Item | null; confidence?: string; picked: number | null }> {
  if (candidates.length === 0) return { item: null, picked: null };
  const content: BetaContentBlockParam[] = [
    { type: "text", text: "Outfit photo:" },
    imageBlock(photo, "image/jpeg"),
    { type: "text", text: matchItemPrompt(worn) },
  ];
  for (const c of candidates) {
    content.push(
      { type: "text", text: `Candidate ${c.id}: ${c.tags.item_type}` },
      imageBlock(await resizedPhoto(c, 480), "image/webp"),
    );
  }
  const r = await askJson<MatchResult>(content, matchSchema(candidates), "medium");
  const chosen = r.match === "none" ? null : (candidates.find((c) => String(c.id) === r.match) ?? null);
  const item = r.confidence === "low" ? null : chosen;
  return { item, confidence: r.confidence, picked: chosen?.id ?? null };
}
