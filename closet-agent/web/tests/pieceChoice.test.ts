// Choosing the exact pieces to wear (lib/pieceChoice.ts): click, remove, "use both?".
import { describe, expect, it } from "vitest";
import { chooseAgain, choiceNote, chosenItems, clashText, isChoiceComplete, pickPiece, removeRow } from "@/lib/pieceChoice";
import type { ItemSummary, PieceChoice } from "@/lib/types";

const item = (id: number, category: string): ItemSummary => ({
  id,
  itemType: `item ${id}`,
  category,
  subcategory: category,
  photoUrl: `/api/photos/${id}`,
});
const chore = item(1, "upper_body");
const field = item(2, "upper_body");
const boots = item(3, "shoes");
const sneakers = item(4, "shoes");

/** A choice with one row per list of options; `picked` = the chosen id per row. */
const choice = (rows: ItemSummary[][], picked: (number | null)[] = rows.map(() => null)): PieceChoice => ({
  rows: rows.map((options, i) => ({ name: `piece ${i + 1}`, options, pickedId: picked[i] })),
  mustNot: [],
  status: "choosing",
});
const ids = (c: PieceChoice) => chosenItems(c).map((i) => i.id);

describe("pickPiece", () => {
  it("is complete only when every row has a piece", () => {
    const start = choice([
      [chore, field],
      [boots, sneakers],
    ]);
    const one = pickPiece(start, 0, 2);
    expect(ids(one)).toEqual([2]);
    expect(isChoiceComplete(one)).toBe(false);
    const both = pickPiece(one, 1, 3);
    expect(ids(both)).toEqual([2, 3]);
    expect(isChoiceComplete(both)).toBe(true);
    expect(start.rows[0].pickedId).toBeNull(); // the old choice isn't changed
  });

  it("replaces an earlier pick in the same row", () => {
    expect(ids(pickPiece(choice([[chore, field]], [1]), 0, 2))).toEqual([2]);
  });
});

describe("removeRow", () => {
  it("drops a piece the user doesn't want after all", () => {
    const left = removeRow(choice([[chore], [boots]], [1, null]), 1);
    expect(ids(left)).toEqual([1]);
    expect(isChoiceComplete(left)).toBe(true);
  });
});

describe("chosenItems", () => {
  it("has a piece chosen in two rows only once", () => {
    expect(
      ids(
        choice(
          [
            [chore, field],
            [chore, boots],
          ],
          [1, 1],
        ),
      ),
    ).toEqual([1]);
  });
});

describe("clashText", () => {
  const clash = (a: ItemSummary, b: ItemSummary) => clashText(choice([[a], [b]], [a.id, b.id]));
  it.each([
    ["shoes", "You chose two pairs of shoes"],
    ["lower_body", "You chose two bottoms"],
    ["dress", "You chose two dresses"],
  ])("asks about two different items of %s", (category, text) => {
    expect(clash(item(7, category), item(8, category))).toBe(text);
  });

  it("names every clash", () => {
    const c = choice([[boots], [sneakers], [item(7, "dress")], [item(8, "dress")]], [3, 4, 7, 8]);
    expect(clashText(c)).toBe("You chose two pairs of shoes and two dresses");
  });

  it("doesn't ask about layers, a jacket with shoes, or the same boots twice", () => {
    expect(clash(chore, field)).toBeNull();
    expect(clash(chore, boots)).toBeNull();
    expect(clash(boots, boots)).toBeNull();
  });
});

describe("chooseAgain", () => {
  it("clears only the pieces that clash", () => {
    const again = chooseAgain(choice([[chore], [boots], [sneakers]], [1, 3, 4]));
    expect(again.rows.map((r) => r.pickedId)).toEqual([1, null, null]);
  });
});

describe("choiceNote", () => {
  it("tells Claude which pieces were chosen, by number and name", () => {
    expect(choiceNote(choice([[chore, field], [boots]], [1, 3]))).toBe("[I chose: #1 item 1, #3 item 3]");
  });
});
