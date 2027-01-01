// The chat's memory, saved in the browser (localStorage) so it survives switching pages and reloading.
// Two lists, kept separately on purpose:
// - `messages`: what you see (photos, review cards, collages, error notes)
// - `apiMessages`: what Claude gets next turn (plain text; photos summarised, errors left out)
// A tiny store (read by components/chat/useChatHistory.ts with useSyncExternalStore): every change is saved
// right away, so no effect is needed to keep localStorage in sync.
import type { Attachment, ChatMessage, PieceChoice, Review, ReviewRow } from "@/lib/types";

export type ChatHistory = { messages: ChatMessage[]; apiMessages: unknown[] };
type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

// v2: v1 chats contain calls to the removed show_wardrobe tool, which the API would now reject.
export const STORAGE_KEY = "closet-agent-chat-v2";
const EMPTY: ChatHistory = { messages: [], apiMessages: [] };

// A message as it may have been saved by an older version (fields since renamed or moved).
type SavedRow = Omit<ReviewRow, "isConfirmed"> & { isConfirmed?: boolean; confirmed?: boolean };
type SavedReview = Omit<Review, "rows"> & { rows: SavedRow[] };
type SavedMessage = ChatMessage & {
  error?: boolean; // now isError
  image?: string; // now attachment { type: "image" }
  collageUrl?: string; // now attachment { type: "image" }
  review?: SavedReview; // now attachment { type: "review" }
};

/** Read a saved chat, including ones saved with older field names: `bubbles` (now `messages`), `error` (now
 * `isError`), `image` / `collageUrl` / `review` (now `attachment`), review rows' `confirmed` (now `isConfirmed`). */
export function parseSaved(json: string | null): ChatHistory {
  try {
    const saved = JSON.parse(json ?? "");
    const messages: SavedMessage[] = saved.messages ?? saved.bubbles ?? [];
    return {
      messages: messages.map(upgradeMessage),
      apiMessages: saved.apiMessages ?? [],
    };
  } catch {
    return EMPTY;
  }
}

function upgradeMessage({ error, image, collageUrl, review, ...m }: SavedMessage): ChatMessage {
  const attachment = resumed(m.attachment) ?? oldAttachment(image ?? collageUrl, review);
  return {
    ...m,
    ...(error !== undefined && m.isError === undefined ? { isError: error } : {}),
    ...(attachment ? { attachment } : {}),
  };
}

/** A page closed while an outfit was being made lost that request: let the user click again. */
function resumed(a: Attachment | undefined): Attachment | undefined {
  return a?.type === "choice" && a.choice.status === "working" ? { ...a, choice: { ...a.choice, status: "choosing" } } : a;
}

function oldAttachment(imageUrl: string | undefined, review: SavedReview | undefined): Attachment | undefined {
  if (imageUrl) return { type: "image", url: imageUrl };
  if (!review) return undefined;
  const rows = review.rows.map(({ confirmed, ...r }) => ({ ...r, isConfirmed: r.isConfirmed ?? !!confirmed }));
  return { type: "review", review: { ...review, rows } };
}

/** A store over `storage`: snapshot(), subscribe(listener), update(change). */
export function createChatStore(storage: KeyValueStorage) {
  let current: ChatHistory | null = null; // loaded on first read
  const listeners = new Set<() => void>();
  const snapshot = () => (current ??= parseSaved(storage.getItem(STORAGE_KEY)));
  return {
    snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    update(change: (h: ChatHistory) => ChatHistory) {
      current = change(snapshot());
      storage.setItem(STORAGE_KEY, JSON.stringify(current));
      listeners.forEach((l) => l());
    },
  };
}

// ---------- changes (pure: history in, new history out) ----------

export const addMessage = (m: ChatMessage) => (h: ChatHistory) => ({ ...h, messages: [...h.messages, m] });

/** An error as a red message (not sent to Claude). */
export const addError = (e: unknown) =>
  addMessage({ role: "assistant", text: `⚠️ ${e instanceof Error ? e.message : String(e)}`, isError: true });

const setAttachment =
  (index: number, attachment: Attachment) =>
  (h: ChatHistory): ChatHistory => ({ ...h, messages: h.messages.map((m, i) => (i === index ? { ...m, attachment } : m)) });

/** Replace the review card attached to message number `index`. */
export const setReview = (index: number, review: Review) => setAttachment(index, { type: "review", review });

/** Replace the clothes to choose from in message number `index`. */
export const setChoice = (index: number, choice: PieceChoice) => setAttachment(index, { type: "choice", choice });

/** Link the photo in message number `index` to its full-size copy (`fullUrl`). */
export const setPhotoLink =
  (index: number, fullUrl: string) =>
  (h: ChatHistory): ChatHistory => ({
    ...h,
    messages: h.messages.map((m, i) =>
      i === index && m.attachment?.type === "image" ? { ...m, attachment: { ...m.attachment, fullUrl } } : m,
    ),
  });

export const setApiMessages = (apiMessages: unknown[]) => (h: ChatHistory) => ({ ...h, apiMessages });
export const appendApiMessages = (more: unknown[]) => (h: ChatHistory) => ({ ...h, apiMessages: [...h.apiMessages, ...more] });
export const clearHistory = () => () => EMPTY;
