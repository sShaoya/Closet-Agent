// useChatHistory: the chat's history (lib/chatHistory.ts) as React state. Must run in the browser (see ChatLoader).
import { useSyncExternalStore } from "react";
import {
  addError,
  addMessage,
  appendApiMessages,
  clearHistory,
  createChatStore,
  setApiMessages,
  setChoice,
  setPhotoLink,
  setReview,
} from "@/lib/chatHistory";
import type { ChatMessage, PieceChoice, Review } from "@/lib/types";

let store: ReturnType<typeof createChatStore> | null = null;
const getStore = () => (store ??= createChatStore(localStorage));

export function useChatHistory() {
  const s = getStore();
  const { messages, apiMessages } = useSyncExternalStore(s.subscribe, s.snapshot);
  return {
    messages,
    apiMessages,
    /** Show a new message; returns its index. */
    add: (m: ChatMessage) => {
      s.update(addMessage(m));
      return s.snapshot().messages.length - 1;
    },
    /** Show an error as a red message (not sent to Claude). */
    addError: (e: unknown) => s.update(addError(e)),
    /** Update the review card in message number `index`. */
    setReview: (index: number, review: Review) => s.update(setReview(index, review)),
    /** Update the clothes to choose from in message number `index`. */
    setChoice: (index: number, choice: PieceChoice) => s.update(setChoice(index, choice)),
    /** Link the photo in message number `index` to its full-size copy. */
    setPhotoLink: (index: number, fullUrl: string) => s.update(setPhotoLink(index, fullUrl)),
    /** Replace / extend what Claude gets next turn. */
    setApiMessages: (m: unknown[]) => s.update(setApiMessages(m)),
    appendApiMessages: (m: unknown[]) => s.update(appendApiMessages(m)),
    /** Start a new chat. */
    reset: () => s.update(clearHistory()),
  };
}
