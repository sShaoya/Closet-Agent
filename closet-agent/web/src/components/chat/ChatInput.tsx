"use client";

// The bar at the bottom of the chat: new chat (↺), attach an outfit photo (📷), text box, Send.
// A photo is only attached when picked (preview + ✕); Send sends it, with the typed text as a caption.
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { shrinkPhoto } from "@/lib/shrinkPhoto";

// previewUrl: a small data URL (nothing to free later); null if the browser can't read the image (Send then reports it).
type Attached = { file: File; previewUrl: string | null };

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
    e.target.value = ""; // allow picking the same file again
    if (!file) return;
    const previewUrl = await shrinkPhoto(file, 240, 0.7).catch(() => null);
    setPhoto({ file, previewUrl }); // attach only; Send sends it
  }

  const handleAttachClick = () => fileRef.current?.click();
  const handleRemovePhoto = () => setPhoto(null);
  const handleTextChange = (e: ChangeEvent<HTMLInputElement>) => setText(e.target.value);

  return (
    <div className="sticky bottom-0 border-t border-neutral-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      {photo && (
        <div className="mb-2 flex items-center gap-2">
          <div className="relative">
            {photo.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- local preview
              <img src={photo.previewUrl} alt="Attached outfit photo" className="h-20 w-16 rounded-lg object-cover" />
            ) : (
              <div className="flex h-20 w-16 items-center justify-center rounded-lg bg-neutral-100 text-2xl">📷</div>
            )}
            <button
              type="button"
              onClick={handleRemovePhoto}
              aria-label="Remove photo"
              className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-neutral-900 text-sm leading-6 text-white"
            >
              ×
            </button>
          </div>
          <p className="text-xs text-neutral-500">Outfit photo attached. Add a note if you like, then tap Send.</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        {hasMessages && (
          <button
            type="button"
            onClick={handleStartNewChat}
            title="New chat"
            aria-label="New chat"
            className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100"
          >
            ↺
          </button>
        )}
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={handlePhotoPicked} />
        <button
          type="button"
          onClick={handleAttachClick}
          disabled={isBusy}
          title={photo ? "Replace the outfit photo" : "Attach an outfit photo"}
          aria-label={photo ? "Replace the outfit photo" : "Attach an outfit photo"}
          className="rounded-full p-2 text-xl hover:bg-neutral-100 disabled:opacity-40"
        >
          📷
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
