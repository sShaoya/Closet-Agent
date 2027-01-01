// Which clothes the user means by "my brown chore jacket" (lib/findPieces.ts).
import { describe, expect, it } from "vitest";
import { makeItem } from "./helpers/tempData";
import { findPieces, offerPieces } from "@/lib/findPieces";
import { clashText } from "@/lib/pieceChoice";
import type { WantedPiece } from "@/lib/types";

const chore = makeItem(1, "upper_body", "jacket", { colors: ["brown"], item_type: "workwear zip-front Chore jacket" });
const field = makeItem(2, "upper_body", "jacket", { colors: ["brown"], item_type: "waxed field jacket" });
const rain = makeItem(3, "upper_body", "raincoat", { colors: ["blue"], item_type: "hooded rain jacket" });
const sneakers = makeItem(4, "shoes", "sneaker", { colors: ["black", "white"], item_type: "high-top canvas sneakers" });
const closet = [chore, field, rain, sneakers];
const JACKETS = ["jacket", "raincoat"];
const find = (wanted: Omit<WantedPiece, "name">) => {
  const { items, isExact } = findPieces({ name: "it", ...wanted }, closet);
  return { ids: items.map((i) => i.id), isExact };
};

describe("findPieces", () => {
  it("finds every piece with the tags; a color matches any of the piece's colors", () => {
    expect(find({ types: JACKETS, colors: ["brown"] })).toEqual({ ids: [1, 2], isExact: true });
    expect(find({ types: ["sneaker"], colors: ["white"] })).toEqual({ ids: [4], isExact: true });
  });

  it("narrows by a word of the name, in any case", () => {
    expect(find({ types: JACKETS, colors: ["brown"], words: ["chore"] })).toEqual({ ids: [1], isExact: true });
  });

  it("needs every word, and a word with a hyphen works", () => {
    expect(find({ types: JACKETS, words: ["zip-front", "chore"] })).toEqual({ ids: [1], isExact: true });
    expect(find({ types: JACKETS, words: ["waxed", "chore"] })).toEqual({ ids: [1, 2, 3], isExact: false });
  });

  it("matches the start of a word, not the middle of one", () => {
    expect(find({ words: ["sneaker"] })).toEqual({ ids: [4], isExact: true });
    expect(find({ words: ["ore"] })).toEqual({ ids: [], isExact: true });
  });

  it("gives all tag matches, marked as not exact, when no name has the word, also when there is only one", () => {
    expect(find({ types: JACKETS, colors: ["brown"], words: ["leather"] })).toEqual({ ids: [1, 2], isExact: false });
    expect(find({ types: JACKETS, colors: ["blue"], words: ["leather"] })).toEqual({ ids: [3], isExact: false });
  });

  it("finds nothing when no piece has the tags", () => {
    expect(find({ types: ["boots"], words: ["chore"] }).ids).toEqual([]);
  });

  it("finds exactly the piece with the number, whatever else is given", () => {
    expect(find({ item_id: 2, colors: ["blue"] })).toEqual({ ids: [2], isExact: true });
    expect(find({ item_id: 99 }).ids).toEqual([]);
  });
});

describe("offerPieces", () => {
  const brownJacket = { name: "brown jacket", types: JACKETS, colors: ["brown"] };
  const leatherJacket = { name: "blue leather jacket", types: JACKETS, colors: ["blue"], words: ["leather"] };
  const picked = (wanted: WantedPiece[]) => offerPieces(wanted, closet, []).choice?.rows.map((r) => r.pickedId);

  it("asks which one when several match, and passes the rules along", () => {
    const offer = offerPieces([brownJacket], closet, [{ types: ["jeans"] }]);
    expect(offer.text).toBe("Which one?");
    expect(offer.choice).toMatchObject({
      rows: [{ name: "brown jacket", options: [{ id: 1 }, { id: 2 }], pickedId: null }],
      mustNot: [{ types: ["jeans"] }],
      status: "choosing",
    });
  });

  it("has already chosen a piece that is the only match, or that the user chose before", () => {
    const chosen = [
      { ...brownJacket, name: "brown chore jacket", words: ["chore"] },
      { name: "sneakers", item_id: 4 },
    ];
    expect(offerPieces(chosen, closet, []).text).toBe("I found your brown chore jacket and sneakers.");
    expect(picked(chosen)).toEqual([1, 4]);
  });

  it("doesn't choose by itself when no name has the word, even if only one piece has the tags", () => {
    expect(offerPieces([leatherJacket], closet, []).text).toBe(
      'I can\'t tell if this one is "leather". Click it if you mean it.',
    );
    expect(offerPieces([{ ...leatherJacket, colors: ["brown"] }], closet, []).text).toBe(
      'I can\'t tell if any of these is "leather". Which one do you mean?',
    );
    expect(picked([leatherJacket])).toEqual([null]);
  });

  it("doesn't ask about two pairs of shoes again when both were chosen before, but does when one is new", () => {
    const boots = makeItem(5, "shoes", "boots", { item_type: "brown boots" });
    const clash = (...wanted: WantedPiece[]) => clashText(offerPieces(wanted, [...closet, boots], []).choice!);
    expect(clash({ item_id: 4 }, { item_id: 5 })).toBeNull();
    expect(clash({ item_id: 4 }, { name: "boots", types: ["boots"] })).toBe("You chose two pairs of shoes");
  });

  it("names every piece it can't find, and then offers nothing", () => {
    const offer = offerPieces([brownJacket, { name: "purple boots", types: ["boots"] }], closet, []);
    expect(offer).toEqual({ text: "I couldn't find purple boots. Can you describe it in other words?" });
  });
});
