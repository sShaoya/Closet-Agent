// useChatActions: everything the chat does, and the status line that shows it's busy — in one place, so each
// flow reads top to bottom: what is shown while it runs, what's called, what's added to the chat.
// Saved history (messages + what Claude gets next turn) comes from useChatHistory; Chat.tsx only renders.
import { useState } from "react";
import { useChatHistory } from "@/components/chat/useChatHistory";
import { analyzeOutfitPhoto, finalizeOutfit, sendMessage, startOutfit } from "@/lib/apiClient";
import { localDate } from "@/lib/dates";
import { draftPhotoUrl } from "@/lib/links";
import { choiceNote, clashText, isChoiceComplete } from "@/lib/pieceChoice";
import { OUTFIT_PHOTO_MAX_PX, shrinkPhoto } from "@/lib/shrinkPhoto";
import type { PieceChoice, Review } from "@/lib/types";

const MAKING_OUTFIT = "Making your outfit…";

export function useChatActions() {
  const history = useChatHistory();
  const [status, setStatus] = useState<string | null>(null); // e.g. "Thinking…" while waiting

  // Visiting another page resets `status`, but the outfit is still being made: the saved history says so.
  const isMakingOutfit = history.messages.some(
    (m) => m.attachment?.type === "choice" && m.attachment.choice.status === "working",
  );

  /** Run one step with a status line (input disabled meanwhile); any error it throws is shown as a red message.
   * A step that must undo something on failure catches, undoes, and rethrows. */
  async function run(label: string, step: () => Promise<void>) {
    setStatus(label);
    try {
      await step();
    } catch (e) {
      history.addError(e);
    } finally {
      setStatus(null);
    }
  }

  async function sendText(text: string) {
    let start: (() => Promise<void>) | undefined; // every wanted piece had exactly one match: no click needed
    await run("Thinking…", async () => {
      history.add({ role: "user", text });
      const reply = await sendMessage(history.apiMessages, text); // on error, apiMessages stay unchanged
      history.setApiMessages(reply.messages);
      // A recommended outfit comes with its collage; Claude's next turn gets only the text (apiMessages).
      const { image, choice } = reply;
      const index = history.add({
        role: "assistant",
        text: reply.text,
        ...(image && { attachment: { type: "image", url: image } }),
        ...(choice && { attachment: { type: "choice", choice } }),
      });
      if (choice && canStart(choice)) start = () => makeOutfit(index, choice);
    });
    await start?.();
  }

  /** Every piece is chosen, and there is nothing to ask the user about. */
  const canStart = (choice: PieceChoice) => isChoiceComplete(choice) && !clashText(choice);

  /** The choice in message `index` changed (a click, or a piece left out). */
  const updateChoice = (index: number, choice: PieceChoice) =>
    canStart(choice) ? makeOutfit(index, choice) : history.setChoice(index, choice);

  /** Make the outfit around the chosen pieces. Without an outfit, the user can choose again. */
  const makeOutfit = (index: number, choice: PieceChoice) =>
    run(MAKING_OUTFIT, async () => {
      history.setChoice(index, { ...choice, status: "working" });
      let isDone = false;
      try {
        const { text, image } = await startOutfit(choice);
        isDone = !!image;
        history.add({ role: "assistant", text, ...(image && { attachment: { type: "image", url: image } }) });
        // Tell the chat model which pieces were chosen, so "no jeans" keeps them.
        if (isDone) {
          history.appendApiMessages([
            { role: "user", content: choiceNote(choice) },
            { role: "assistant", content: text },
          ]);
        }
      } finally {
        history.setChoice(index, { ...choice, status: isDone ? "done" : "choosing" });
      }
    });

  const sendOutfitPhoto = (file: File, caption: string) =>
    run("Looking at your outfit…", async () => {
      const [upload, thumb] = await Promise.all([
        shrinkPhoto(file, OUTFIT_PHOTO_MAX_PX, 0.88),
        shrinkPhoto(file, 360, 0.7),
      ]).catch(() => {
        throw new Error("I couldn't open that image. Try a JPEG or PNG photo.");
      });
      const photoIndex = history.add({ role: "user", text: caption, attachment: { type: "image", url: thumb } });
      const { text, draftId, review } = await analyzeOutfitPhoto(upload.split(",")[1]);
      history.setPhotoLink(photoIndex, draftPhotoUrl(draftId)); // the server kept the photo: it opens full size for 24 h
      // No review = not an outfit photo: just Claude's reply.
      history.add({ role: "assistant", text, ...(review && { attachment: { type: "review", review } }) });
    });

  /** The review card in message `index` changed (confirm / change / remove / add). */
  const updateReview = (index: number, review: Review) => history.setReview(index, review);

  const makeCollage = (index: number, review: Review) =>
    run("Making your collage…", async () => {
      history.setReview(index, { ...review, status: "saving" }); // card buttons hidden meanwhile
      try {
        const result = await finalizeOutfit(review, localDate());
        history.setReview(index, { ...review, status: "done" });
        history.add({ role: "assistant", text: result.text, attachment: { type: "image", url: result.collageUrl } });
        // Tell the chat model what happened, so follow-up questions have context.
        history.appendApiMessages([
          { role: "user", content: "[I sent a photo of my outfit and confirmed the pieces]" },
          { role: "assistant", content: result.text },
        ]);
      } catch (e) {
        history.setReview(index, { ...review, status: "reviewing" }); // let the user try again
        throw e; // run shows the error
      }
    });

  return {
    messages: history.messages,
    status: status ?? (isMakingOutfit ? MAKING_OUTFIT : null),
    isBusy: status !== null || isMakingOutfit,
    sendText,
    sendOutfitPhoto,
    updateReview,
    makeCollage,
    updateChoice,
    makeOutfit,
    startNewChat: history.reset,
  };
}
