// Above the chat input: the outfit photo you picked but haven't sent yet, with × to remove it.
// previewUrl is null when the browser can't read the image: a placeholder is shown instead.
import { ImageOff, X } from "lucide-react";

export default function AttachedPhoto({ previewUrl, onRemove }: { previewUrl: string | null; onRemove: () => void }) {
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
      <p className="text-xs text-neutral-500">Outfit photo attached. Add a note if you like, then tap Send.</p>
    </div>
  );
}
