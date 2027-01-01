// Choosing the exact pieces to wear (pure: choice in, new choice out). One row of pictures per piece the user named;
// used by the card in the chat (components/chat/choice/) and by useChatActions.
import { andList } from "@/lib/itemRules";
import type { ItemSummary, PieceChoice, PieceRow } from "@/lib/types";

const pickedItem = (row: PieceRow) => row.options.find((o) => o.id === row.pickedId);

export const pickPiece = (choice: PieceChoice, rowIndex: number, itemId: number): PieceChoice => ({
  ...choice,
  rows: choice.rows.map((row, i) => (i === rowIndex ? { ...row, pickedId: itemId } : row)),
});

/** The user doesn't want this piece after all. */
export const removeRow = (choice: PieceChoice, rowIndex: number): PieceChoice => ({
  ...choice,
  rows: choice.rows.filter((_, i) => i !== rowIndex),
});

/** The chosen items, each once. */
export function chosenItems(choice: PieceChoice): ItemSummary[] {
  const items = choice.rows.flatMap((row) => pickedItem(row) ?? []);
  return items.filter((item, i) => items.findIndex((other) => other.id === item.id) === i);
}

export const isChoiceComplete = (choice: PieceChoice): boolean =>
  choice.rows.length > 0 && choice.rows.every((row) => pickedItem(row));

// Categories of which one person wears one item at a time. Tops and accessories can be worn together.
const ONE_AT_A_TIME: Record<string, string> = { shoes: "two pairs of shoes", lower_body: "two bottoms", dress: "two dresses" };

/** Pieces that were all chosen for an earlier outfit don't clash: the user already said "use both". */
const clashingCategories = (choice: PieceChoice) =>
  Object.keys(ONE_AT_A_TIME).filter(
    (category) =>
      chosenItems(choice).filter((i) => i.category === category).length > 1 &&
      choice.rows.some((row) => pickedItem(row)?.category === category && !row.isFromBefore),
  );

/** "You chose two pairs of shoes", or null if the chosen pieces can be worn together. The user decides what to do. */
export function clashText(choice: PieceChoice): string | null {
  const clashes = clashingCategories(choice);
  return clashes.length ? `You chose ${andList(clashes.map((c) => ONE_AT_A_TIME[c]))}` : null;
}

/** Clear the picks that clash; the others stay. */
export function chooseAgain(choice: PieceChoice): PieceChoice {
  const clashes = clashingCategories(choice);
  const isClashing = (row: PieceRow) => clashes.includes(pickedItem(row)?.category ?? "");
  return { ...choice, rows: choice.rows.map((row) => (isClashing(row) ? { ...row, pickedId: null } : row)) };
}

/** What Claude reads in later turns, so "no jeans" can keep the chosen pieces (lib/llm/prompts/chat.ts explains it). */
export const choiceNote = (choice: PieceChoice): string =>
  `[I chose: ${chosenItems(choice)
    .map((i) => `#${i.id} ${i.itemType}`)
    .join(", ")}]`;
