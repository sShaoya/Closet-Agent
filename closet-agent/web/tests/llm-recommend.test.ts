// Claude calls 2 and 3 of an outfit recommendation (lib/llm/recommend.ts), with Claude (askJson) and the photo
// resizer faked: no API calls, no cost.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeItem } from "./helpers/tempData";

vi.mock("@/lib/llm/client", async (original) => ({ ...(await original<object>()), askJson: vi.fn() }));
vi.mock("@/lib/photos", () => ({ resizedPhoto: vi.fn(async () => Buffer.from("photo")) }));

const { askJson } = await import("@/lib/llm/client");
const { candidatesSchema, chooseCandidates, outfitSchema, pickOutfit } = await import("@/lib/llm/recommend");
const { candidatesPrompt, pickOutfitPrompt } = await import("@/lib/llm/prompts/recommend");
const { schemaErrors } = await import("@/lib/llm/validate");
const ask = vi.mocked(askJson);

const WEATHER = { place: "Vancouver, BC", date: "2026-12-09", feelsLikeLowC: 2.6, feelsLikeHighC: 9.4 };

beforeEach(() => ask.mockReset());

describe("candidatesSchema", () => {
  it("allows only the listed ids", () => {
    const schema = candidatesSchema([3, 7]);
    expect(schemaErrors({ candidate_ids: ["3", "7"] }, schema)).toEqual([]);
    expect(schemaErrors({ candidate_ids: ["5"] }, schema)).toHaveLength(1);
  });
});

describe("candidatesPrompt", () => {
  it("states the weather in whole degrees and includes the closet text", () => {
    const prompt = candidatesPrompt(WEATHER, "## shoes / shoes\n- #4 white sneakers", 16);
    expect(prompt).toContain("Vancouver: feels like 3 to 9 °C");
    expect(prompt).toContain("select up to 16 wardrobe items");
    expect(prompt).toContain("a top and a bottom, or a dress, plus shoes");
    expect(prompt).toContain("- #4 white sneakers");
  });
});

describe("chooseCandidates", () => {
  const allowed = Array.from({ length: 20 }, (_, i) => makeItem(i + 1, "upper_body", "shirt"));

  it("keeps the first 16 unique ids, in Claude's order", async () => {
    const ids = [5, 5, ...Array.from({ length: 17 }, (_, i) => 20 - i)].map(String);
    ask.mockResolvedValueOnce({ candidate_ids: ids });
    const result = await chooseCandidates(WEATHER, "closet", allowed);
    expect(result.map((i) => i.id)).toEqual([5, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6]);
  });

  it("drops ids that aren't allowed", async () => {
    ask.mockResolvedValueOnce({ candidate_ids: ["2", "99"] });
    expect((await chooseCandidates(WEATHER, "closet", allowed)).map((i) => i.id)).toEqual([2]);
  });

  it("asks once, as text only, with medium effort", async () => {
    ask.mockResolvedValueOnce({ candidate_ids: [] });
    await chooseCandidates(WEATHER, "closet", allowed);
    expect(ask).toHaveBeenCalledTimes(1);
    const [content, , effort] = ask.mock.calls[0];
    expect(content.every((b) => b.type === "text")).toBe(true);
    expect(effort).toBe("medium");
  });
});

describe("chooseCandidates with pieces the user chose", () => {
  const allowed = Array.from({ length: 20 }, (_, i) => makeItem(i + 1, "upper_body", "shirt"));
  const ids = (items: { id: number }[]) => items.map((i) => i.id);

  it("keeps the chosen piece when Claude leaves it out, and still gives at most 16", async () => {
    ask.mockResolvedValueOnce({ candidate_ids: Array.from({ length: 16 }, (_, i) => String(i + 1)) });
    const result = await chooseCandidates(WEATHER, "closet", allowed, [allowed[19]]);
    expect(ids(result)).toEqual([20, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });

  it("has the chosen piece only once when Claude names it too, and tells Claude about it", async () => {
    ask.mockResolvedValueOnce({ candidate_ids: ["3", "20"] });
    expect(ids(await chooseCandidates(WEATHER, "closet", allowed, [allowed[19]]))).toEqual([20, 3]);
    const sent = JSON.stringify(ask.mock.calls[0][0]);
    expect(sent).toContain("#20 shirt item");
    expect(sent).toContain("select up to 15 wardrobe items"); // room for the chosen piece, so nothing Claude needs is cut
  });
});

describe("outfitSchema", () => {
  it("allows only the candidates' ids", () => {
    const schema = outfitSchema([makeItem(4, "shoes", "shoes"), makeItem(9, "dress", "dress")]);
    expect(schemaErrors({ item_ids: ["4", "9"], reason: "warm" }, schema)).toEqual([]);
    expect(schemaErrors({ item_ids: ["5"], reason: "" }, schema)).toHaveLength(1);
  });
});

describe("pickOutfitPrompt", () => {
  it("states the weather and asks for a complete outfit", () => {
    const prompt = pickOutfitPrompt(WEATHER);
    expect(prompt).toContain("Vancouver: feels like 3 to 9 °C");
    expect(prompt).toContain("a top and a bottom, or a dress, plus shoes");
  });
});

describe("pickOutfit", () => {
  const candidates = [makeItem(1, "dress", "dress"), makeItem(2, "shoes", "shoes"), makeItem(3, "accessories", "bag")];

  it("sends each candidate's photo and returns the chosen items with the reason", async () => {
    ask.mockResolvedValueOnce({ item_ids: ["2", "1"], reason: "A light dress for a mild day." });
    const result = await pickOutfit(WEATHER, candidates);
    expect(result).toEqual({ items: [candidates[1], candidates[0]], reason: "A light dress for a mild day." });
    const [content] = ask.mock.calls[0];
    expect(content.filter((b) => b.type === "image")).toHaveLength(3);
    expect(content).toContainEqual({ type: "text", text: "Candidate 3: bag item" });
  });

  it("says which pieces must be in the outfit, and which one the last answer forgot", async () => {
    ask.mockResolvedValue({ item_ids: ["1"], reason: "ok" });
    const text = (call: number) => {
      const block = ask.mock.calls[call][0][0];
      return block.type === "text" ? block.text : "";
    };
    await pickOutfit(WEATHER, candidates, [candidates[2]]);
    expect(text(0)).toContain("MUST contain all of these items, which the user chose: 3 (bag item)");
    expect(text(0)).not.toContain("last answer");

    await pickOutfit(WEATHER, candidates, [candidates[2]], [candidates[2]]);
    expect(text(1)).toContain("Your last answer left out 3 (bag item)");
  });

  it("names no required pieces when the user chose none", async () => {
    ask.mockResolvedValue({ item_ids: ["1"], reason: "ok" });
    await pickOutfit(WEATHER, candidates);
    expect(JSON.stringify(ask.mock.calls[0][0])).not.toContain("MUST");
  });
});
