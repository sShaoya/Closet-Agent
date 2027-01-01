// Claude's two jobs in the outfit recommendation (orchestrated by lib/recommend.ts):
//   chooseCandidates (call 2): from the closet as text, up to 16 items that could make an outfit today.
//   pickOutfit (call 3): from those candidates' photos, the outfit and why.
import type { BetaContentBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { askJson, imageBlock } from "@/lib/llm/client";
import { candidatesPrompt, pickOutfitPrompt } from "@/lib/llm/prompts/recommend";
import type { JsonSchema } from "@/lib/llm/validate";
import { resizedPhoto } from "@/lib/photos";
import type { Item, Weather } from "@/lib/types";

const MAX_CANDIDATES = 16;

/** Claude may only name the ids in `allowedIds`. */
export function candidatesSchema(allowedIds: number[]): JsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    required: ["candidate_ids"],
    properties: {
      candidate_ids: { type: "array", items: { type: "string", enum: allowedIds.map(String) } },
    },
  };
}

/** Up to 16 of the `allowed` items, in Claude's order, chosen from `closet` (the allowed items as text). The pieces the
 * user chose (`mustHave`) always come first: code adds them, so Claude can't drop them here. */
export async function chooseCandidates(
  weather: Weather,
  closet: string,
  allowed: Item[],
  mustHave: Item[] = [],
): Promise<Item[]> {
  const r = await askJson<{ candidate_ids: string[] }>(
    [{ type: "text", text: candidatesPrompt(weather, closet, MAX_CANDIDATES - mustHave.length, mustHave) }],
    candidatesSchema(allowed.map((i) => i.id)),
    "medium",
  );
  const byId = new Map(allowed.map((i) => [String(i.id), i]));
  const picked = r.candidate_ids.flatMap((id) => byId.get(id) ?? []);
  return [...new Set([...mustHave, ...picked])].slice(0, MAX_CANDIDATES);
}

/** Claude may only name the candidates' ids. */
export function outfitSchema(candidates: Item[]): JsonSchema {
  return {
    type: "object",
    additionalProperties: false,
    required: ["item_ids", "reason"],
    properties: {
      item_ids: { type: "array", items: { type: "string", enum: candidates.map((c) => String(c.id)) } },
      reason: { type: "string" },
    },
  };
}

/** The outfit Claude picks from the candidates' photos (unique items, in Claude's order) and why. Claude is told to use
 * `mustHave`, but that is only a request: the caller checks it, and asks again with the `forgotten` ones. */
export async function pickOutfit(
  weather: Weather,
  candidates: Item[],
  mustHave: Item[] = [],
  forgotten: Item[] = [],
): Promise<{ items: Item[]; reason: string }> {
  const content: BetaContentBlockParam[] = [{ type: "text", text: pickOutfitPrompt(weather, mustHave, forgotten) }];
  for (const c of candidates) {
    content.push(
      { type: "text", text: `Candidate ${c.id}: ${c.tags.item_type}` },
      imageBlock(await resizedPhoto(c, 480), "image/webp"),
    );
  }
  const r = await askJson<{ item_ids: string[]; reason: string }>(content, outfitSchema(candidates), "medium");
  const byId = new Map(candidates.map((c) => [String(c.id), c]));
  return { items: [...new Set(r.item_ids)].flatMap((id) => byId.get(id) ?? []), reason: r.reason.trim() };
}
