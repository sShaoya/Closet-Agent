"use client";

// How one ChatMessage looks on screen: your text or outfit photo, or the assistant's reply
// (text, collage, review card) in a rounded box.
import Markdown from "react-markdown";
import OutfitReview from "@/components/chat/OutfitReview";
import type { ChatMessage, Review } from "@/lib/types";

export default function ChatMessageView({
  message: m,
  updateReview,
  makeCollage,
}: {
  message: ChatMessage;
  updateReview: (r: Review) => void;
  makeCollage: (r: Review) => void;
}) {
  const isMine = m.role === "user";
  return (
    <div className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
      {m.image ? (
        <div className="flex max-w-[60%] flex-col items-end gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
          <img src={m.image} alt="Your outfit photo" className="max-h-72 rounded-2xl object-cover" />
          {m.text && (
            <span className="rounded-2xl bg-neutral-900 px-3.5 py-2 text-[15px] whitespace-pre-wrap text-white">{m.text}</span>
          )}
        </div>
      ) : (
        <div
          className={`${m.review ? "w-full max-w-md" : "max-w-[85%]"} rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${style(m)}`}
        >
          {m.collageUrl && (
            <a href={m.collageUrl} target="_blank" rel="noreferrer" className="mb-2 block">
              {/* eslint-disable-next-line @next/next/no-img-element -- generated collage */}
              <img src={m.collageUrl} alt="Outfit collage" className="w-full rounded-xl border border-neutral-100" />
            </a>
          )}
          {isMine ? (
            <span className="whitespace-pre-wrap">{m.text}</span>
          ) : (
            <div className="space-y-2 [&_li]:ml-4 [&_ol]:list-decimal [&_strong]:font-semibold [&_ul]:list-disc">
              <Markdown>{m.text}</Markdown>
            </div>
          )}
          {m.review && <OutfitReview review={m.review} updateReview={updateReview} makeCollage={makeCollage} />}
        </div>
      )}
    </div>
  );
}

function style(m: ChatMessage) {
  if (m.role === "user") return "bg-neutral-900 text-white";
  if (m.isError) return "bg-red-50 text-red-800";
  return "border border-neutral-200 bg-white";
}
