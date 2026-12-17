// useChatActions: everything the chat does, and the status line that shows it's busy — in one place, so each
// flow reads top to bottom: what is shown while it runs, what's called, what's added to the chat.
// Saved history (messages + what Claude gets next turn) comes from useChatHistory; Chat.tsx only renders.
import { useState } from "react";
import { useChatHistory } from "@/components/chat/useChatHistory";
import { analyzeOutfitPhoto, finalizeOutfit, sendMessage } from "@/lib/apiClient";
import { localDate } from "@/lib/dates";
import { draftPhotoUrl } from "@/lib/links";
import { OUTFIT_PHOTO_MAX_PX, shrinkPhoto } from "@/lib/shrinkPhoto";
import type { Review } from "@/lib/types";

export function useChatActions() {
  const history = useChatHistory();
  const [status, setStatus] = useState<string | null>(null); // e.g. "Thinking…" while waiting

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

  const sendText = (text: string) =>
    run("Thinking…", async () => {
      history.add({ role: "user", text });
      const reply = await sendMessage(history.apiMessages, text); // on error, apiMessages stay unchanged
      history.setApiMessages(reply.messages);
      // A recommended outfit comes with its collage; Claude's next turn gets only the text (apiMessages).
      history.add({
        role: "assistant",
        text: reply.text,
        ...(reply.image && { attachment: { type: "image", url: reply.image } }),
      });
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
    status,
    isBusy: status !== null,
    sendText,
    sendOutfitPhoto,
    updateReview,
    makeCollage,
    startNewChat: history.reset,
  };
}
