"use client";

// The bar at the bottom of the chat: new chat, attach an outfit photo (camera), text box, Send.
// A photo is only attached when picked (preview + ×); Send sends it, with the typed text as a caption.
import { Camera, RotateCcw } from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import AttachedPhoto from "@/components/chat/AttachedPhoto";
import { shrinkPhoto } from "@/lib/shrinkPhoto";

// previewUrl: a small data URL (nothing to free later); null if the browser can't read the image (Send then reports it).
// hasMorePicked: more than one photo was picked; only the first is attached.
type Attached = { file: File; previewUrl: string | null; hasMorePicked: boolean };

export default function ChatInput({
  isBusy,
  hasMessages,
  sendText,
  sendOutfitPhoto,
  handleStartNewChat,
}: {
  isBusy: boolean;
  hasMessages: boolean;
  sendText: (text: string) => void;
  sendOutfitPhoto: (file: File, caption: string) => void;
  handleStartNewChat: () => void;
}) {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<Attached | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const isSendable = !isBusy && (!!photo || !!text.trim());

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isSendable) return;
    if (photo) sendOutfitPhoto(photo.file, text.trim());
    else sendText(text.trim());
    setText("");
    setPhoto(null);
  }

  async function handlePhotoPicked(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const hasMorePicked = (e.target.files?.length ?? 0) > 1;
    e.target.value = ""; // allow picking the same file again
    if (!file) return;
    const previewUrl = await shrinkPhoto(file, 240, 0.7).catch(() => null);
    setPhoto({ file, previewUrl, hasMorePicked }); // attach only; Send sends it
  }

  const handleAttachClick = () => fileRef.current?.click();
  const handleRemovePhoto = () => setPhoto(null);
  const attachLabel = photo ? "Replace the outfit photo" : "Attach an outfit photo";
  const handleTextChange = (e: ChangeEvent<HTMLInputElement>) => setText(e.target.value);

  return (
    <div className="sticky bottom-0 border-t border-neutral-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      {photo && <AttachedPhoto previewUrl={photo.previewUrl} hasMorePicked={photo.hasMorePicked} onRemove={handleRemovePhoto} />}

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        {hasMessages && (
          <button
            type="button"
            onClick={handleStartNewChat}
            disabled={isBusy} // a reply on its way would land in the new chat
            title="New chat"
            aria-label="New chat"
            className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100 disabled:opacity-40"
          >
            <RotateCcw size={20} />
          </button>
        )}
        {/* `multiple` keeps the iPhone picker on the album, where a tapped photo can be unselected; single-photo mode
            takes the first tap as final (#8). handlePhotoPicked uses only the first photo. */}
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={handlePhotoPicked} />
        <button
          type="button"
          onClick={handleAttachClick}
          disabled={isBusy}
          title={attachLabel}
          aria-label={attachLabel}
          className="rounded-full p-2 text-neutral-700 hover:bg-neutral-100 disabled:opacity-40"
        >
          <Camera size={22} />
        </button>
        <input
          value={text}
          onChange={handleTextChange}
          placeholder={photo ? "Add a note (optional)…" : "Ask about your wardrobe…"}
          className="min-w-0 flex-1 rounded-full border border-neutral-300 px-4 py-2.5 text-base outline-none focus:border-neutral-900"
        />
        <button
          type="submit"
          disabled={!isSendable}
          className="rounded-full bg-neutral-900 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40"
        >
          Send
        </button>
      </form>
    </div>
  );
}
