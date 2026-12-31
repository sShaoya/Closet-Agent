// The chat's recommend_outfit tool: what Claude is told about it, and the check of what Claude sends.
import type { BetaTool } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { isEmptyRule } from "@/lib/itemRules";
import { type JsonSchema, schemaErrors } from "@/lib/llm/validate";
import type { ItemRule } from "@/lib/types";
import { COLOR_FAMILIES, PATTERNS, SUBCATEGORIES } from "@/lib/vocab";

const INPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["must_not", "no_tag"], // a missing field is refused, not read as "no rules"
  properties: {
    must_not: {
      type: "array",
      description:
        "Clothes the outfit must NOT have; [] if the user named none. One entry = one group of clothes to leave out. " +
        "Parts inside an entry narrow it down: no black jeans = [{types: [jeans], colors: [black]}]. Separate wishes " +
        "are separate entries: no jeans, no black = [{types: [jeans]}, {colors: [black]}].",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          types: { type: "array", items: { type: "string", enum: SUBCATEGORIES } },
          colors: { type: "array", items: { type: "string", enum: COLOR_FAMILIES } },
          pattern: { type: "string", enum: PATTERNS },
        },
      },
    },
    no_tag: {
      type: "array",
      description:
        "Words for things the user does NOT want that no type, color or pattern can express, such as leather, stripes, " +
        "a brand or a shade like navy, in the user's own words; [] if none.",
      items: { type: "string" },
    },
  },
} satisfies JsonSchema;

export const RECOMMEND_TOOL: BetaTool = {
  name: "recommend_outfit",
  description:
    "Suggest one complete outfit for today from the user's wardrobe, for today's weather in Vancouver, leaving out " +
    "what they wore in the last 3 days and what they say they don't want to wear. Use it when they ask what to wear " +
    "today, or change what they don't want after a suggestion.",
  input_schema: INPUT_SCHEMA,
};

/** The rules and untagged words of all recommend_outfit calls in one reply, joined; null if one can't be used. */
export function readRecommendInputs(inputs: unknown[]): { mustNot: ItemRule[]; noTag: string[] } | null {
  const mustNot = new Map<string, ItemRule>(); // by content: the same rule in two calls counts once
  const noTag = new Set<string>();
  for (const input of inputs) {
    const errors = schemaErrors(input, INPUT_SCHEMA);
    const sent = (errors.length ? {} : input) as { must_not?: ItemRule[]; no_tag?: string[] };
    const rules = sent.must_not ?? [];
    if (errors.length || rules.some(isEmptyRule)) {
      console.error("recommend_outfit input can't be used:", errors.length ? errors.slice(0, 5) : "an empty rule");
      return null;
    }
    for (const rule of rules) mustNot.set(JSON.stringify(rule), rule);
    for (const word of sent.no_tag ?? []) noTag.add(word);
  }
  return { mustNot: [...mustNot.values()], noTag: [...noTag] };
}
