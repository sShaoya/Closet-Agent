import { describe, expect, it } from "vitest";
import { addRow, changeRowItem, confirmedItemIds, confirmRow, isReviewReady, newReview, removeRow, rowsLeft } from "@/lib/review";
import type { ItemSummary, SuggestedPiece } from "@/lib/types";

const item = (id: number): ItemSummary => ({ id, itemType: `item ${id}`, category: "shoes", subcategory: "shoes", photoUrl: "" });
const piece = (suggestion: ItemSummary | null): SuggestedPiece => ({
  detected: { type: "shoes", itemType: "sneakers" },
  suggestion,
  confidence: "high",
  alternatives: [],
});

describe("review edits", () => {
  const start = newReview("draft-1", [piece(item(1)), piece(null)]);

  it("starts unconfirmed, with suggestions as the items", () => {
    expect(start.status).toBe("reviewing");
    expect(start.rows.map((r) => [r.key, r.item?.id ?? null, r.isConfirmed])).toEqual([
      ["d0", 1, false],
      ["d1", null, false],
    ]);
    expect(rowsLeft(start)).toBe(2);
    expect(isReviewReady(start)).toBe(false);
  });

  it("is ready once every row has a confirmed item", () => {
    const r = changeRowItem(confirmRow(start, "d0"), "d1", item(2));
    expect(rowsLeft(r)).toBe(0);
    expect(isReviewReady(r)).toBe(true);
    expect(confirmedItemIds(r)).toEqual([1, 2]);
  });

  it("removing the missing row also makes it ready", () => {
    const r = removeRow(confirmRow(start, "d0"), "d1");
    expect(isReviewReady(r)).toBe(true);
  });

  it("added rows are confirmed", () => {
    const r = addRow(start, item(3), "added-1");
    expect(r.rows.at(-1)).toMatchObject({ key: "added-1", detected: null, isConfirmed: true });
    expect(rowsLeft(r)).toBe(2);
  });

  it("an empty review is never ready", () => {
    expect(isReviewReady(removeRow(removeRow(start, "d0"), "d1"))).toBe(false);
  });

  it("does not change the review passed in", () => {
    confirmRow(start, "d0");
    expect(start.rows[0].isConfirmed).toBe(false);
  });
});
