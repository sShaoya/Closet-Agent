"use client";

// Review card for an outfit photo: confirm / change / remove each detected piece, add missing ones,
// then "Make collage" once everything is confirmed. The edits themselves are in lib/review.ts.
import { Check, X } from "lucide-react";
import { useState } from "react";
import ItemPicker from "@/components/chat/ItemPicker";
import ReviewButton from "@/components/chat/ReviewButton";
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
        <div
          key={r.key}
          className={`flex items-center gap-2 rounded-xl border p-2 ${r.item && r.isConfirmed ? "border-green-300 bg-green-50/60" : "border-neutral-200"}`}
        >
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-neutral-200 bg-white">
            {r.item ? (
              // eslint-disable-next-line @next/next/no-img-element -- /api/photos already resizes
              <img src={r.item.photoUrl} alt={r.item.itemType} className="h-full w-full object-contain" />
            ) : (
              <div className="flex h-full items-center justify-center text-2xl text-neutral-300">?</div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-neutral-500">{r.detected ? `I saw: ${r.detected.itemType}` : "Added by you"}</p>
            <p className="truncate text-sm font-medium">{r.item ? r.item.itemType : "Not found in your wardrobe"}</p>
            {isEditable && (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {r.item && !r.isConfirmed && (
                  <ReviewButton isPrimary onClick={() => handleConfirm(r.key)}>
                    <Check size={14} /> Confirm
                  </ReviewButton>
                )}
                {r.item && r.isConfirmed && (
                  <span className="flex items-center gap-1 py-1 text-xs font-medium text-green-700">
                    <Check size={14} /> Confirmed
                  </span>
                )}
                <ReviewButton onClick={() => handleChangeItem(r.key)}>{r.item ? "Change" : "Pick from wardrobe"}</ReviewButton>
                <ReviewButton onClick={() => handleRemove(r.key)}>
                  <X size={14} /> Remove
                </ReviewButton>
              </div>
            )}
          </div>
        </div>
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
