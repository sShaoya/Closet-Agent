// Editing the outfit review card: pure functions from one Review to the next.
import type { ItemSummary, Review, ReviewRow, SuggestedPiece } from "@/lib/types";

/** The review card for the server's suggested pieces: nothing confirmed yet. */
export function newReview(draftId: string, pieces: SuggestedPiece[]): Review {
  const rows: ReviewRow[] = pieces.map((p, i) => ({
    key: `d${i}`,
    detected: p.detected,
    item: p.suggestion,
    isConfirmed: false,
    alternatives: p.alternatives,
  }));
  return { draftId, rows, status: "reviewing" };
}

const updateRow = (review: Review, key: string, patch: Partial<ReviewRow>): Review => ({
  ...review,
  rows: review.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)),
});

export const confirmRow = (review: Review, key: string) => updateRow(review, key, { isConfirmed: true });

/** The user picked `item` for this row: it counts as confirmed. */
export const changeRowItem = (review: Review, key: string, item: ItemSummary) =>
  updateRow(review, key, { item, isConfirmed: true });

export const removeRow = (review: Review, key: string): Review => ({ ...review, rows: review.rows.filter((r) => r.key !== key) });

/** A piece Claude missed, added by the user (confirmed). `key` must be unique within the review. */
export const addRow = (review: Review, item: ItemSummary, key: string): Review => ({
  ...review,
  rows: [...review.rows, { key, detected: null, item, isConfirmed: true, alternatives: [] }],
});

const isRowDone = (r: ReviewRow) => !!r.item && r.isConfirmed;

/** Rows still to confirm (or to pick an item for). */
export const rowsLeft = (review: Review) => review.rows.filter((r) => !isRowDone(r)).length;

/** Every row has a confirmed item, and there is at least one. */
export const isReviewReady = (review: Review) => review.rows.length > 0 && rowsLeft(review) === 0;

/** Ids of the confirmed items, for the collage. Call only when isReviewReady. */
export const confirmedItemIds = (review: Review) => review.rows.flatMap((r) => (r.item ? [r.item.id] : []));
