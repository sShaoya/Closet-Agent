// A message from you, on the right: your outfit photo with an optional note under it, or plain text.
import type { ChatMessage } from "@/lib/types";

export default function UserMessage({ message: m }: { message: ChatMessage }) {
  if (m.attachment?.type === "image")
    return (
      <div className="flex justify-end">
        <div className="flex max-w-[60%] flex-col items-end gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
          <img src={m.attachment.url} alt="Your outfit photo" className="max-h-72 rounded-2xl object-cover" />
          {m.text && (
            <span className="rounded-2xl bg-neutral-900 px-3.5 py-2 text-[15px] whitespace-pre-wrap text-white">{m.text}</span>
          )}
        </div>
      </div>
    );

  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-2xl bg-neutral-900 px-3.5 py-2.5 text-[15px] leading-relaxed text-white">
        <span className="whitespace-pre-wrap">{m.text}</span>
      </div>
    </div>
  );
}
