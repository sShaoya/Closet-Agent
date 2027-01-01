"use client";

// A message from Claude, on the left: its text (Markdown), with the outfit collage above it, or the review card
// or the clothes to choose from below it, if attached. Errors are the same box in red.
import Markdown from "react-markdown";
import PieceChoice from "@/components/chat/choice/PieceChoice";
import OutfitReview from "@/components/chat/review/OutfitReview";
import type { ChatMessage, PieceChoice as Choice, Review } from "@/lib/types";

/** What the cards in a message can do. */
export type CardActions = {
  updateReview: (r: Review) => void;
  makeCollage: (r: Review) => void;
  isBusy: boolean;
  updateChoice: (c: Choice) => void;
  makeOutfit: (c: Choice) => void;
};

export default function AssistantMessage({
  message: m,
  updateReview,
  makeCollage,
  isBusy,
  updateChoice,
  makeOutfit,
}: { message: ChatMessage } & CardActions) {
  const a = m.attachment;
  const width = a?.type === "review" || a?.type === "choice" ? "w-full max-w-md" : "max-w-[85%]";
  const colors = m.isError ? "bg-red-50 text-red-800" : "border border-neutral-200 bg-white";

  return (
    <div className="flex justify-start">
      <div className={`${width} rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${colors}`}>
        {a?.type === "image" && (
          <a href={a.url} target="_blank" rel="noreferrer" className="mb-2 block">
            {/* eslint-disable-next-line @next/next/no-img-element -- generated collage */}
            <img src={a.url} alt="Outfit collage" className="w-full rounded-xl border border-neutral-100" />
          </a>
        )}
        <div className="space-y-2 [&_li]:ml-4 [&_ol]:list-decimal [&_strong]:font-semibold [&_ul]:list-disc">
          <Markdown>{m.text}</Markdown>
        </div>
        {a?.type === "review" && <OutfitReview review={a.review} updateReview={updateReview} makeCollage={makeCollage} />}
        {a?.type === "choice" && (
          <PieceChoice choice={a.choice} isBusy={isBusy} updateChoice={updateChoice} makeOutfit={makeOutfit} />
        )}
      </div>
    </div>
  );
}
