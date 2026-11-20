"use client";

// How one ChatMessage looks on screen: your outfit photo (PhotoMessage), or a rounded box with your text or
// the assistant's reply (collage, text, review card).
import Markdown from "react-markdown";
import OutfitReview from "@/components/chat/OutfitReview";
import PhotoMessage from "@/components/chat/PhotoMessage";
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
  if (m.image) return <PhotoMessage image={m.image} caption={m.text} />;

  const isMine = m.role === "user";
  return (
    <div className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
      <div className={bubbleClass(m)}>
        {m.collageUrl && (
          <a href={m.collageUrl} target="_blank" rel="noreferrer" className="mb-2 block">
            {/* eslint-disable-next-line @next/next/no-img-element -- generated collage */}
            <img src={m.collageUrl} alt="Outfit collage" className="w-full rounded-xl border border-neutral-100" />
          </a>
        )}
        {isMine ? <span className="whitespace-pre-wrap">{m.text}</span> : <AssistantText text={m.text} />}
        {m.review && <OutfitReview review={m.review} updateReview={updateReview} makeCollage={makeCollage} />}
      </div>
    </div>
  );
}

function AssistantText({ text }: { text: string }) {
  return (
    <div className="space-y-2 [&_li]:ml-4 [&_ol]:list-decimal [&_strong]:font-semibold [&_ul]:list-disc">
      <Markdown>{text}</Markdown>
    </div>
  );
}

function bubbleClass(m: ChatMessage) {
  const width = m.review ? "w-full max-w-md" : "max-w-[85%]";
  return `${width} rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${colors(m)}`;
}

function colors(m: ChatMessage) {
  if (m.role === "user") return "bg-neutral-900 text-white";
  if (m.isError) return "bg-red-50 text-red-800";
  return "border border-neutral-200 bg-white";
}
