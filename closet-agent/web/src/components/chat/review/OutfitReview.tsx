"use client";

// Review card for an outfit photo: confirm / change / remove each detected piece, add missing ones,
// then "Make collage" once everything is confirmed. The edits themselves are in lib/review.ts.
import { useState } from "react";
import ItemPicker from "@/components/chat/review/ItemPicker";
import ReviewItem from "@/components/chat/review/ReviewItem";
import { addRow, changeRowItem, confirmRow, isReviewReady, removeRow, rowsLeft } from "@/lib/review";
import type { ItemSummary, Review } from "@/lib/types";

type Picking = { mode: "change"; key: string } | { mode: "add" } | null;

export default function OutfitReview({
  review,
  updateReview,
  makeCollage,
}: {
  review: Review;
  updateReview: (r: Review) => void;
  makeCollage: (r: Review) => void;
}) {
  const [picking, setPicking] = useState<Picking>(null);
  const isEditable = review.status === "reviewing";
  const isReady = isReviewReady(review);
  const pickingRow = picking?.mode === "change" ? review.rows.find((r) => r.key === picking.key) : undefined;

  function handlePick(item: ItemSummary) {
    if (picking?.mode === "change") updateReview(changeRowItem(review, picking.key, item));
    if (picking?.mode === "add") updateReview(addRow(review, item, `added-${Date.now()}`));
    setPicking(null);
  }

  const handleConfirm = (key: string) => updateReview(confirmRow(review, key));
  const handleChangeItem = (key: string) => setPicking({ mode: "change", key });
  const handleRemove = (key: string) => updateReview(removeRow(review, key));
  const handleAddMissing = () => setPicking({ mode: "add" });
  const handleMakeCollage = () => makeCollage(review);
  const handleClosePicker = () => setPicking(null);

  return (
    <div className="mt-2 space-y-2">
      {review.rows.map((r) => (
        <ReviewItem
          key={r.key}
          row={r}
          isEditable={isEditable}
          confirm={() => handleConfirm(r.key)}
          changeItem={() => handleChangeItem(r.key)}
          remove={() => handleRemove(r.key)}
        />
      ))}

      {isEditable && (
        <>
          <button
            onClick={handleAddMissing}
            className="w-full rounded-xl border border-dashed border-neutral-300 py-2 text-sm text-neutral-600 hover:bg-neutral-50"
          >
            + Add a missing item
          </button>
          <button
            disabled={!isReady}
            onClick={handleMakeCollage}
            className="w-full rounded-xl bg-neutral-900 py-2.5 text-sm font-medium text-white disabled:opacity-40"
          >
            {isReady ? "Make collage" : `Make collage (${rowsLeft(review)} to confirm)`}
          </button>
        </>
      )}

      {picking && (
        <ItemPicker
          title={
            picking.mode === "add"
              ? "Add an item"
              : `Which item is it?${pickingRow?.detected ? ` (${pickingRow.detected.itemType})` : ""}`
          }
          startType={pickingRow?.detected?.type ?? pickingRow?.item?.category}
          suggestions={pickingRow?.alternatives}
          pickItem={handlePick}
          close={handleClosePicker}
        />
      )}
    </div>
  );
}
