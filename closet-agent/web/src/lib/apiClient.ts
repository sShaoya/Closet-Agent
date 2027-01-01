// The browser's calls to our API routes. Each returns plain data or throws an Error with a message fit to show.
import { confirmedItemIds, newReview } from "@/lib/review";
import { chosenItems } from "@/lib/pieceChoice";
import type { AnalyzeResponse, FinalizeResponse, PieceChoice, Review } from "@/lib/types";

async function post<T>(url: string, body: unknown, fetchFn: typeof fetch): Promise<T> {
  const res = await fetchFn(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

/** A normal chat turn. `messages` is the full API conversation so far. */
export async function sendMessage(messages: unknown[], text: string, fetchFn: typeof fetch = fetch) {
  return post<{ text: string; messages: unknown[]; image?: string; choice?: PieceChoice }>(
    "/api/chat",
    { messages: [...messages, { role: "user", content: text }] },
    fetchFn,
  );
}

/** Today's outfit around the chosen pieces. No image = no outfit; `text` says why. */
export async function startOutfit(choice: PieceChoice, fetchFn: typeof fetch = fetch) {
  const itemIds = chosenItems(choice).map((i) => i.id);
  return post<{ text: string; image?: string }>("/api/recommendations", { itemIds, mustNot: choice.mustNot }, fetchFn);
}

/** Step 1 of an outfit: check the photo and get the pieces to review (no review = not an outfit photo). */
export async function analyzeOutfitPhoto(
  imageBase64: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ text: string; draftId: string; review?: Review }> {
  const data = await post<AnalyzeResponse>("/api/ootd", { image: imageBase64 }, fetchFn);
  if (!data.isOutfit) return { text: data.text, draftId: data.draftId };
  return { text: data.text, draftId: data.draftId, review: newReview(data.draftId, data.pieces) };
}

/** Step 2: make the collage from the confirmed pieces and save the outfit. */
export async function finalizeOutfit(review: Review, date: string, fetchFn: typeof fetch = fetch) {
  const data = await post<FinalizeResponse>(
    "/api/ootd/finalize",
    { draftId: review.draftId, itemIds: confirmedItemIds(review), date },
    fetchFn,
  );
  if (!data.isSaved) throw new Error(data.text);
  return { text: data.text, collageUrl: data.collageUrl };
}
