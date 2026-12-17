// Above the chat input: the outfit photo you picked but haven't sent yet, with × to remove it.
// previewUrl is null when the browser can't read the image: a placeholder is shown instead.
// hasMorePicked: the user picked several photos (the picker allows it, #8); say that only the first one is used.
import { ImageOff, X } from "lucide-react";

export default function AttachedPhoto({
  previewUrl,
  hasMorePicked,
  onRemove,
}: {
  previewUrl: string | null;
  hasMorePicked: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <div className="relative">
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- local preview
          <img src={previewUrl} alt="Attached outfit photo" className="h-20 w-16 rounded-lg object-cover" />
        ) : (
          <div className="flex h-20 w-16 items-center justify-center rounded-lg bg-neutral-100 text-neutral-400">
            <ImageOff size={24} />
          </div>
        )}
        <button
          type="button"
          onClick={onRemove}
          aria-label="Remove photo"
          className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-neutral-900 text-white"
        >
          <X size={14} />
        </button>
      </div>
      <div className="text-xs text-neutral-500">
        <p>Outfit photo attached. Add a note if you like, then tap Send.</p>
        {hasMorePicked && <p className="mt-1 text-amber-700">Only the first photo is used. Send one outfit at a time.</p>}
      </div>
    </div>
  );
}
