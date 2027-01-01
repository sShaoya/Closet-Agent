import { describe, expect, it, vi } from "vitest";
import { analyzeOutfitPhoto, finalizeOutfit, sendMessage, startOutfit } from "@/lib/apiClient";
import { newReview } from "@/lib/review";

const fetchReturning = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }));

describe("sendMessage", () => {
  it("posts the conversation with the new user message", async () => {
    const f = fetchReturning({ text: "hey", messages: [] });
    expect(await sendMessage([{ role: "user", content: "a" }], "b", f)).toEqual({ text: "hey", messages: [] });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/chat");
    expect(JSON.parse(init!.body as string).messages).toEqual([
      { role: "user", content: "a" },
      { role: "user", content: "b" },
    ]);
  });
  it("passes on a recommended outfit's collage URL", async () => {
    const f = fetchReturning({ text: "Wear this", messages: [], image: "/api/recommendations/2026-12-09-0123abcd.jpg" });
    expect((await sendMessage([], "what should I wear today?", f)).image).toBe("/api/recommendations/2026-12-09-0123abcd.jpg");
  });
  it("passes on the clothes to choose from", async () => {
    const choice = { rows: [], mustNot: [], status: "choosing" };
    expect((await sendMessage([], "my jacket", fetchReturning({ text: "Which one?", messages: [], choice }))).choice).toEqual(
      choice,
    );
  });
  it("throws the server's error message", async () => {
    await expect(sendMessage([], "x", fetchReturning({ error: "Claude API error" }, 502))).rejects.toThrow("Claude API error");
  });
  it("throws a generic message when the error isn't JSON", async () => {
    const f = vi.fn(async () => new Response("<html>", { status: 500 }));
    await expect(sendMessage([], "x", f)).rejects.toThrow("Request failed (500)");
  });
});

describe("analyzeOutfitPhoto", () => {
  it("returns the text and the photo's draft id when it isn't an outfit photo", async () => {
    expect(await analyzeOutfitPhoto("abc", fetchReturning({ isOutfit: false, text: "That's a cat!", draftId: "d-9" }))).toEqual({
      text: "That's a cat!",
      draftId: "d-9",
    });
  });
  it("builds the review card from the suggested pieces", async () => {
    const pieces = [{ detected: { type: "shoes", itemType: "sneakers" }, suggestion: null, confidence: null, alternatives: [] }];
    const r = await analyzeOutfitPhoto("abc", fetchReturning({ isOutfit: true, text: "Found 1", draftId: "d-123", pieces }));
    expect(r.review).toEqual(newReview("d-123", pieces));
    expect(r.draftId).toBe("d-123");
  });
});

describe("finalizeOutfit", () => {
  const item = { id: 5, itemType: "", category: "shoes", subcategory: "shoes", photoUrl: "" };
  const review = newReview("d-123", [
    { detected: { type: "shoes", itemType: "x" }, suggestion: item, confidence: "high", alternatives: [] },
  ]);

  it("sends the confirmed item ids and returns the collage", async () => {
    const f = fetchReturning({ isSaved: true, text: "Saved", outfitId: 1, collageUrl: "/api/outfits/1/collage" });
    expect(await finalizeOutfit(review, "2026-11-16", f)).toEqual({ text: "Saved", collageUrl: "/api/outfits/1/collage" });
    expect(JSON.parse(f.mock.calls[0][1]!.body as string)).toEqual({ draftId: "d-123", itemIds: [5], date: "2026-11-16" });
  });
  it("throws the server's message when nothing was saved", async () => {
    await expect(finalizeOutfit(review, "2026-11-16", fetchReturning({ isSaved: false, text: "expired" }))).rejects.toThrow(
      "expired",
    );
  });
});

describe("startOutfit", () => {
  const option = { id: 7, itemType: "chore jacket", category: "upper_body", subcategory: "jacket", photoUrl: "/api/photos/7" };
  const mustNot = [{ types: ["jeans"] }];
  const choice = { rows: [{ name: "jacket", options: [option], pickedId: 7 }], mustNot, status: "working" as const };

  it("sends the chosen ids with the rules and returns the outfit", async () => {
    const f = fetchReturning({ text: "With your chore jacket.", image: "/api/recommendations/x.jpg" });
    expect(await startOutfit(choice, f)).toEqual({ text: "With your chore jacket.", image: "/api/recommendations/x.jpg" });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/recommendations");
    expect(JSON.parse(init!.body as string)).toEqual({ itemIds: [7], mustNot });
  });
});
