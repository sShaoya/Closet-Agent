// The chat's recommend_outfit tool: what Claude is told about it, and the check of what Claude sends.
import type { BetaTool } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { isEmptyRule } from "@/lib/itemRules";
import { type JsonSchema, schemaErrors } from "@/lib/llm/validate";
import type { ItemRule, WantedPiece } from "@/lib/types";
import { COLOR_FAMILIES, PATTERNS, SUBCATEGORIES } from "@/lib/vocab";

const TAGS = {
  types: { type: "array", items: { type: "string", enum: SUBCATEGORIES } },
  colors: { type: "array", items: { type: "string", enum: COLOR_FAMILIES } },
  pattern: { type: "string", enum: PATTERNS },
} satisfies Record<string, JsonSchema>;

const RULE = { type: "object", additionalProperties: false, properties: TAGS } satisfies JsonSchema;

const INPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["must_have", "must_not", "no_tag"], // a missing field is refused, not read as "no rules"
  properties: {
    must_have: {
      type: "array",
      description:
        "Pieces the user WANTS to wear today; [] if they named none. One entry = one piece of clothing: my brown chore " +
        "jacket and white sneakers = [{name: brown chore jacket, types: [jacket, down, raincoat, fleece], colors: [brown], " +
        "words: [chore]}, {name: white sneakers, types: [sneaker, running_shoes], colors: [white]}]. The app shows the matching clothes " +
        "and the user picks one.",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string", description: "The piece in the user's words, in English, without my or the" },
          ...TAGS,
          words: {
            type: "array",
            description:
              "Single English words that no type, color or pattern can express, such as chore, leather, striped or a brand; " +
              "the app looks for them in the names of the clothes",
            items: { type: "string" },
          },
          item_id: {
            type: "integer",
            description:
              "Only for a piece the user already chose: the number after # in the conversation. Then give no tags or words.",
          },
        },
      },
    },
    must_not: {
      type: "array",
      description:
        "Clothes the outfit must NOT have; [] if the user named none. One entry = one group of clothes to leave out. " +
        "Parts inside an entry narrow it down: no black jeans = [{types: [jeans], colors: [black]}]. Separate wishes " +
        "are separate entries: no jeans, no black = [{types: [jeans]}, {colors: [black]}].",
      items: RULE,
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
    "what they wore in the last 3 days and what they say they don't want to wear, or build it around the pieces they want to " +
    "wear. Use it when they ask what to wear today, name a piece they want to wear or have styled, or change what they want " +
    "or don't want after a suggestion.",
  input_schema: INPUT_SCHEMA,
};

/** Rules that come back from the browser: checked like the ones Claude sends. */
export const isRuleList = (value: unknown): value is ItemRule[] =>
  !schemaErrors(value, { type: "array", items: RULE }).length && !(value as ItemRule[]).some(isEmptyRule);

/** A chosen piece needs only its number; any other needs a name to show and something to search for. */
const isUnusablePiece = (piece: WantedPiece) =>
  piece.item_id === undefined && (!piece.name || (isEmptyRule(piece) && !piece.words?.some((word) => word.trim())));

/** The wanted pieces, rules and untagged words of all recommend_outfit calls in one reply, joined; null if one can't be
 * used. */
export function readRecommendInputs(inputs: unknown[]): { mustHave: WantedPiece[]; mustNot: ItemRule[]; noTag: string[] } | null {
  const mustHave = new Map<string, WantedPiece>(); // by content: the same piece or rule in two calls counts once
  const mustNot = new Map<string, ItemRule>();
  const noTag = new Set<string>();
  for (const input of inputs) {
    const errors = schemaErrors(input, INPUT_SCHEMA);
    const sent = (errors.length ? {} : input) as { must_have?: WantedPiece[]; must_not?: ItemRule[]; no_tag?: string[] };
    const pieces = sent.must_have ?? [];
    const rules = sent.must_not ?? [];
    if (errors.length || rules.some(isEmptyRule) || pieces.some(isUnusablePiece)) {
      console.error(
        "recommend_outfit input can't be used:",
        errors.length ? errors.slice(0, 5) : "an empty rule or piece, or a piece with no name",
      );
      return null;
    }
    for (const piece of pieces) mustHave.set(JSON.stringify(piece), piece);
    for (const rule of rules) mustNot.set(JSON.stringify(rule), rule);
    for (const word of sent.no_tag ?? []) noTag.add(word);
  }
  return { mustHave: [...mustHave.values()], mustNot: [...mustNot.values()], noTag: [...noTag] };
}

/** Whether Claude tried to name a piece, for the message when the input can't be used. */
export const namesPieces = (inputs: unknown[]): boolean =>
  inputs.some((input) => {
    const pieces = (input as { must_have?: unknown } | null)?.must_have;
    return Array.isArray(pieces) && pieces.length > 0;
  });
