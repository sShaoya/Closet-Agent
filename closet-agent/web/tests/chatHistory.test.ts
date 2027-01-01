import { describe, expect, it, vi } from "vitest";
import {
  addError,
  addMessage,
  appendApiMessages,
  clearHistory,
  createChatStore,
  parseSaved,
  setChoice,
  setPhotoLink,
  setReview,
  STORAGE_KEY,
} from "@/lib/chatHistory";

const memoryStorage = (initial: Record<string, string> = {}) => {
  const data = { ...initial };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
};

describe("parseSaved", () => {
  it("returns an empty chat for nothing or junk", () => {
    expect(parseSaved(null)).toEqual({ messages: [], apiMessages: [] });
    expect(parseSaved("{oops")).toEqual({ messages: [], apiMessages: [] });
  });
  it("reads chats saved with older field names", () => {
    const old = JSON.stringify({
      bubbles: [
        { role: "assistant", text: "boom", error: true },
        {
          role: "assistant",
          text: "check",
          review: {
            draftId: "x",
            status: "done",
            rows: [{ key: "d0", detected: null, item: null, confirmed: true, alternatives: [] }],
          },
        },
      ],
      apiMessages: [{ role: "user", content: "hi" }],
    });
    const h = parseSaved(old);
    expect(h.messages[0]).toEqual({ role: "assistant", text: "boom", isError: true });
    expect(h.messages[1].attachment).toEqual({
      type: "review",
      review: {
        draftId: "x",
        status: "done",
        rows: [{ key: "d0", detected: null, item: null, isConfirmed: true, alternatives: [] }],
      },
    });
    expect(h.apiMessages).toHaveLength(1);
  });
  it("moves an old photo or collage into an image attachment", () => {
    const old = JSON.stringify({
      messages: [
        { role: "user", text: "my look", image: "data:image/jpeg;base64,AAA" },
        { role: "assistant", text: "Saved", collageUrl: "/api/outfits/1/collage" },
        { role: "user", text: "plain" },
      ],
      apiMessages: [],
    });
    expect(parseSaved(old).messages).toEqual([
      { role: "user", text: "my look", attachment: { type: "image", url: "data:image/jpeg;base64,AAA" } },
      { role: "assistant", text: "Saved", attachment: { type: "image", url: "/api/outfits/1/collage" } },
      { role: "user", text: "plain" },
    ]);
  });
  it("keeps messages already saved with an attachment as they are", () => {
    const message = { role: "assistant", text: "Saved", attachment: { type: "image", url: "/api/outfits/2/collage" } };
    expect(parseSaved(JSON.stringify({ messages: [message], apiMessages: [] })).messages).toEqual([message]);
  });
});

describe("createChatStore", () => {
  it("saves every change and notifies subscribers", () => {
    const storage = memoryStorage();
    const store = createChatStore(storage);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.update(addMessage({ role: "user", text: "hi" }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(JSON.parse(storage.data[STORAGE_KEY]).messages).toEqual([{ role: "user", text: "hi" }]);

    unsubscribe();
    store.update(clearHistory());
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.snapshot()).toEqual({ messages: [], apiMessages: [] });
  });

  it("loads what was saved, and returns the same snapshot until something changes", () => {
    const storage = memoryStorage({
      [STORAGE_KEY]: JSON.stringify({ messages: [{ role: "user", text: "saved" }], apiMessages: [] }),
    });
    const store = createChatStore(storage);
    expect(store.snapshot().messages[0].text).toBe("saved");
    expect(store.snapshot()).toBe(store.snapshot()); // useSyncExternalStore needs a stable snapshot
  });
});

describe("changes", () => {
  const empty = { messages: [], apiMessages: [] };
  const addedLater = { role: "user" as const, text: "b" };
  it("addError adds a red message", () => {
    expect(addError(new Error("nope"))(empty).messages).toEqual([{ role: "assistant", text: "⚠️ nope", isError: true }]);
  });
  it("setReview replaces only that message's review", () => {
    const h = {
      messages: [
        { role: "user" as const, text: "a" },
        { role: "assistant" as const, text: "b" },
      ],
      apiMessages: [],
    };
    const review = { draftId: "x", rows: [], status: "done" as const };
    const next = setReview(1, review)(h);
    expect(next.messages[1]).toEqual({ role: "assistant", text: "b", attachment: { type: "review", review } });
    expect(next.messages[0]).toBe(h.messages[0]);
  });
  it("setPhotoLink links only that message's photo, and the link survives saving and loading", () => {
    const h = {
      messages: [
        { role: "user" as const, text: "", attachment: { type: "image" as const, url: "data:small" } },
        { role: "user" as const, text: "", attachment: { type: "image" as const, url: "data:other" } },
      ],
      apiMessages: [],
    };
    const next = setPhotoLink(0, "/api/drafts/x/photo")(h);
    expect(next.messages[0].attachment).toEqual({ type: "image", url: "data:small", fullUrl: "/api/drafts/x/photo" });
    expect(next.messages[1]).toBe(h.messages[1]);
    expect(parseSaved(JSON.stringify(next)).messages[0].attachment).toEqual(next.messages[0].attachment);
  });
  it("setChoice replaces only that message's choice, and the choice survives saving and loading", () => {
    const option = { id: 1, itemType: "chore jacket", category: "upper_body", subcategory: "jacket", photoUrl: "/api/photos/1" };
    const choice = { rows: [{ name: "jacket", options: [option], pickedId: 1 }], mustNot: [], status: "done" as const };
    const h = { ...empty, messages: [{ role: "assistant" as const, text: "Which one?" }, addedLater] };
    const next = setChoice(0, choice)(h);
    expect(next.messages[0]).toEqual({ role: "assistant", text: "Which one?", attachment: { type: "choice", choice } });
    expect(next.messages[1]).toBe(addedLater);
    expect(parseSaved(JSON.stringify(next))).toEqual(next);

    // The page was closed while the outfit was being made: that request is gone, so the user can click again.
    const interrupted = setChoice(0, { ...choice, status: "working" })(h);
    expect(parseSaved(JSON.stringify(interrupted)).messages[0].attachment).toMatchObject({ choice: { status: "choosing" } });
  });
  it("appendApiMessages keeps earlier ones", () => {
    expect(appendApiMessages([2, 3])({ messages: [], apiMessages: [1] }).apiMessages).toEqual([1, 2, 3]);
  });
});
