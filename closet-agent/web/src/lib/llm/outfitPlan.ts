// Step 2 of the outfit recommendation: Claude plans the outfit as slots, each with constraints and a shortlist of ids.
// The schema pins every name to the real vocabulary; checkPlan() then enforces what a schema can't.
import { askJson, LlmReplyError } from "@/lib/llm/client";
import { outfitPlanPrompt, type PlanPromptInput } from "@/lib/llm/prompts/outfitPlan";
import type { JsonSchema } from "@/lib/llm/validate";
import type { Item, OutfitPlan, OutfitSlot, PlanSlot, Taxonomy } from "@/lib/types";
import { COLORS, PATTERNS, WARMTH_LEVELS } from "@/lib/vocab";

/** The wardrobe category each slot's items come from. */
export const SLOT_CATEGORY: Record<OutfitSlot, string> = {
  outer: "upper_body",
  top: "upper_body",
  bottom: "lower_body",
  dress: "dress",
  shoes: "shoes",
  bag: "accessories",
  scarf: "accessories",
  hat: "accessories",
};
const SLOTS = Object.keys(SLOT_CATEGORY) as OutfitSlot[];

export function planSchema(tax: Taxonomy, itemIds: number[]): JsonSchema {
  const warmth: JsonSchema = { type: "integer", enum: WARMTH_LEVELS };
  return {
    type: "object",
    additionalProperties: false,
    required: ["occasion", "style", "slots", "notes"],
    properties: {
      occasion: { type: "string" },
      style: { type: "string" },
      slots: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["slot", "category", "subcategories", "warmth", "colors", "pattern", "candidate_ids"],
          properties: {
            slot: { type: "string", enum: SLOTS },
            category: { type: "string", enum: tax.map((t) => t.category) },
            subcategories: { type: "array", items: { type: "string", enum: [...new Set(tax.flatMap((t) => t.subcategories))] } },
            warmth: {
              type: "object",
              additionalProperties: false,
              required: ["min", "max"],
              properties: { min: warmth, max: warmth },
            },
            colors: { type: "array", items: { type: "string", enum: COLORS } },
            pattern: { type: "string", enum: [...PATTERNS, "any"] },
            candidate_ids: { type: "array", items: { type: "integer", enum: itemIds } },
          },
        },
      },
      notes: { type: "array", items: { type: "string" } },
    },
  };
}

/** Clean a schema-valid plan against the real wardrobe. Small slips are fixed and reported in `fixes`
 * (ids from the wrong group dropped, warmth range swapped, repeated slots dropped); a plan that can't be used throws. */
export function checkPlan(plan: OutfitPlan, items: Item[], tax: Taxonomy): { plan: OutfitPlan; fixes: string[] } {
  const fixes: string[] = [];
  const byId = new Map(items.map((it) => [it.id, it]));
  const seen = new Set<OutfitSlot>();
  const slots: PlanSlot[] = [];

  for (const s of plan.slots) {
    if (seen.has(s.slot)) {
      fixes.push(`${s.slot}: repeated slot dropped`);
      continue;
    }
    if (s.category !== SLOT_CATEGORY[s.slot]) {
      fixes.push(`${s.slot}: category ${s.category} doesn't fit the slot, slot dropped`);
      continue;
    }
    const allowed = tax.find((t) => t.category === s.category)?.subcategories ?? [];
    const subcategories = s.subcategories.filter((sub) => allowed.includes(sub));
    if (subcategories.length < s.subcategories.length) fixes.push(`${s.slot}: subcategories outside ${s.category} dropped`);
    if (subcategories.length === 0) {
      fixes.push(`${s.slot}: no subcategories left, slot dropped`);
      continue;
    }
    const warmth = s.warmth.min <= s.warmth.max ? s.warmth : { min: s.warmth.max, max: s.warmth.min };
    if (warmth !== s.warmth) fixes.push(`${s.slot}: warmth min/max swapped`);
    const ids = [...new Set(s.candidate_ids)].filter((id) => {
      const it = byId.get(id);
      return it !== undefined && it.category === s.category && subcategories.includes(it.subcategory);
    });
    if (ids.length < s.candidate_ids.length) fixes.push(`${s.slot}: ${s.candidate_ids.length - ids.length} candidate(s) dropped`);
    seen.add(s.slot);
    slots.push({ ...s, subcategories, warmth, candidate_ids: ids });
  }

  if (slots.length === 0) throw new LlmReplyError("Claude's outfit plan had no usable pieces. Please try again.");
  if (seen.has("dress") && (seen.has("top") || seen.has("bottom"))) {
    throw new LlmReplyError("Claude's outfit plan mixed a dress with a top or bottom. Please try again.");
  }
  return { plan: { ...plan, slots }, fixes };
}

/** Ask Claude for today's outfit plan. `items` and `tax` are the whole wardrobe (also summarised in `input.closet`). */
export async function planOutfit(input: PlanPromptInput, items: Item[], tax: Taxonomy) {
  const schema = planSchema(
    tax,
    items.map((it) => it.id),
  );
  const raw = await askJson<OutfitPlan>([{ type: "text", text: outfitPlanPrompt(input) }], schema, "medium");
  return { raw, ...checkPlan(raw, items, tax) };
}
