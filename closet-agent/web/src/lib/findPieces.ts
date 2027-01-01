// Which of the user's clothes are "my brown chore jacket"? Claude turns the words into tags and extra words
// (lib/llm/recommendTool.ts); this code searches. No Claude call. If several match, the user clicks one.
import { andList, isEmptyRule, matches, orList } from "@/lib/itemRules";
import { isChoiceComplete } from "@/lib/pieceChoice";
import type { Item, ItemRule, PieceChoice, WantedPiece } from "@/lib/types";
import { itemSummary } from "@/lib/wardrobe";

const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** The clothes that fit one wanted piece: by tags, then by its extra words, which must each start a word of the name.
 * `isExact: false` = no name has the words, so these are all the tag matches: the user must choose, even from one. */
export function findPieces(wanted: WantedPiece, items: Item[]): { items: Item[]; isExact: boolean } {
  if (wanted.item_id !== undefined) return { items: items.filter((i) => i.id === wanted.item_id), isExact: true };

  const hasTags = !isEmptyRule(wanted);
  const byTags = hasTags ? items.filter((i) => matches(i, wanted)) : items;
  const words = (wanted.words ?? []).flatMap(wordsOf);
  const byWords = byTags.filter((i) => {
    const name = wordsOf(i.tags.item_type);
    return words.every((word) => name.some((n) => n.startsWith(word)));
  });
  if (byWords.length || !hasTags) return { items: byWords, isExact: true };
  return { items: byTags, isExact: false };
}

/** The answer to "I want to wear …": the matching clothes of each wanted piece, to choose from in the chat. A piece with
 * exactly one match is already chosen. If a piece isn't found, the text says so and there is no choice. */
export function offerPieces(wanted: WantedPiece[], items: Item[], mustNot: ItemRule[]): { text: string; choice?: PieceChoice } {
  const found = wanted.map((piece) => ({ piece, ...findPieces(piece, items) }));
  const missing = found.filter((f) => !f.items.length).map((f) => f.piece.name ?? "that piece");
  if (missing.length) {
    return { text: `I couldn't find ${orList(missing)}. Can you describe ${missing.length > 1 ? "them" : "it"} in other words?` };
  }

  const rows = found.map(({ piece, items: options, isExact }) => ({
    name: piece.name ?? options[0].tags.item_type, // no name only for a piece chosen before
    options: options.map(itemSummary),
    pickedId: options.length === 1 && isExact ? options[0].id : null,
    ...(piece.item_id !== undefined && { isFromBefore: true }),
  }));
  const choice: PieceChoice = { rows, mustNot, status: "choosing" };
  if (isChoiceComplete(choice)) {
    return { text: `I found your ${andList(rows.map((r) => r.name))}.`, choice };
  }
  const unsure = found.filter((f) => !f.isExact);
  if (!unsure.length) return { text: "Which one?", choice };
  const words = orList(unsure.flatMap((f) => f.piece.words ?? []).map((w) => `"${w}"`));
  const text = rows.every((r) => r.options.length === 1)
    ? `I can't tell if this one is ${words}. Click it if you mean it.`
    : `I can't tell if any of these is ${words}. Which one do you mean?`;
  return { text, choice };
}
