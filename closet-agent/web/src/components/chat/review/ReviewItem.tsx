// One piece on the review card: its wardrobe photo, what Claude saw and which item it matched, and the
// Confirm / Change / Remove buttons (only while the card can still be edited).
import { Check, X } from "lucide-react";
import ReviewButton from "@/components/chat/review/ReviewButton";
import type { ReviewRow } from "@/lib/types";

export default function ReviewItem({
  row: r,
  isEditable,
  confirm,
  changeItem,
  remove,
}: {
  row: ReviewRow;
  isEditable: boolean;
  confirm: () => void;
  changeItem: () => void;
  remove: () => void;
}) {
  const isConfirmed = !!r.item && r.isConfirmed;

  return (
    <div
      className={`flex items-center gap-2 rounded-xl border p-2 ${isConfirmed ? "border-green-300 bg-green-50/60" : "border-neutral-200"}`}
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
              <ReviewButton isPrimary onClick={confirm}>
                <Check size={14} /> Confirm
              </ReviewButton>
            )}
            {isConfirmed && (
              <span className="flex items-center gap-1 py-1 text-xs font-medium text-green-700">
                <Check size={14} /> Confirmed
              </span>
            )}
            <ReviewButton onClick={changeItem}>{r.item ? "Change" : "Pick from wardrobe"}</ReviewButton>
            <ReviewButton onClick={remove}>
              <X size={14} /> Remove
            </ReviewButton>
          </div>
        )}
      </div>
    </div>
  );
}
