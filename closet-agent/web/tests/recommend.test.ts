// Today's outfit recommendation (openspec/specs/outfit-recommendation/spec.md), on a temporary data folder.
// Claude (askJson) and the weather service (fetchFn) are faked: no API calls, no cost.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { insertItem, makeDataDir, testQuery } from "./helpers/tempData";
import { wardrobeKey } from "@/lib/wardrobe";

vi.mock("@/lib/llm/client", async (original) => ({ ...(await original<object>()), askJson: vi.fn() }));

const dir = makeDataDir();
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
process.env.CLOSET_CACHE_DIR = path.join(dir, ".cache");
const { askJson } = await import("@/lib/llm/client");
const { recentSince, recommendOutfit } = await import("@/lib/recommend");
const { getItem, listItems } = await import("@/lib/db/items");
const ask = vi.mocked(askJson);

const NOW = new Date(2026, 11, 9, 8, 0); // 2026-12-09, 8 am
const WEATHER_REPLY = {
  daily: { time: ["2026-12-09"], apparent_temperature_min: [2.6], apparent_temperature_max: [9.4] },
};
const weatherOk = async () => Response.json(WEATHER_REPLY);

/** A wardrobe item with a real photo file (the collage and call 3 read it). */
async function itemWithPhoto(category: string, subcategory: string, itemType: string) {
  const id = await insertItem(dir, { category, subcategory, tags: { item_type: itemType } });
  const file = path.join(dir, wardrobeKey((await getItem(id))!));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width: 60, height: 60, channels: 3, background: "#336699" } })
    .png()
    .toFile(file);
  return id;
}
const shirt = await itemWithPhoto("upper_body", "shirt", "white shirt");
const tee = await itemWithPhoto("upper_body", "shirt", "striped tee");
const jeans = await itemWithPhoto("lower_body", "jeans", "blue jeans");
const dress = await itemWithPhoto("dress", "dress", "green dress");
const boots = await itemWithPhoto("shoes", "shoes", "brown boots");
const sneakers = await itemWithPhoto("shoes", "shoes", "white sneakers");

/** Save an outfit worn on `date` with these items (test setup only). */
async function wear(date: string, ...itemIds: number[]) {
  const [{ id }] = await testQuery<{ id: number }>(
    "INSERT INTO outfits (photo_path, worn_on) VALUES ('x.jpg', $1) RETURNING id",
    [date],
  );
  for (const itemId of itemIds) await testQuery("INSERT INTO outfit_items (outfit_id, item_id) VALUES ($1, $2)", [id, itemId]);
}
async function outfitCount() {
  const [{ n }] = await testQuery<{ n: number }>("SELECT COUNT(*)::int AS n FROM outfits");
  return n;
}
const recommendationFiles = () =>
  fs.existsSync(path.join(dir, "recommendations")) ? fs.readdirSync(path.join(dir, "recommendations")) : [];
/** The closet text Claude got in call 2. */
const call2Text = () => {
  const block = ask.mock.calls[0][0][0];
  return block.type === "text" ? block.text : "";
};

const INCOMPLETE = "I couldn't put together a complete outfit. Please try again.";

beforeEach(async () => {
  ask.mockReset();
  await testQuery("DELETE FROM outfit_items");
  await testQuery("DELETE FROM outfits");
  fs.rmSync(path.join(dir, "recommendations"), { recursive: true, force: true });
});

describe("recentSince", () => {
  it("is two days before today, so today and the two days before count as recent", () => {
    expect(recentSince(NOW)).toBe("2026-12-07");
    expect(recentSince(new Date(2026, 0, 1))).toBe("2025-12-30");
  });
});

describe("recommendOutfit", () => {
  it("recommends a complete outfit with the weather, the reason, the items and a collage", async () => {
    ask
      .mockResolvedValueOnce({ candidate_ids: [shirt, jeans, boots, dress].map(String) })
      .mockResolvedValueOnce({ item_ids: [shirt, jeans, boots].map(String), reason: "Layers for a cool day." });
    const before = await outfitCount();

    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk });

    expect(result.text).toBe(
      "Today in Vancouver it feels like 3 to 9 °C.\n\nLayers for a cool day.\n\n- white shirt\n- blue jeans\n- brown boots",
    );
    expect(result.image).toMatch(/^\/api\/recommendations\/2026-12-09-[0-9a-f]{8}\.jpg$/);
    expect(recommendationFiles()).toEqual([result.image!.split("/").pop()]);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(await outfitCount()).toBe(before); // only a suggestion: nothing saved as worn
  });

  it("leaves out items worn today or the two days before, but not three days ago", async () => {
    await wear("2026-12-07", tee);
    await wear("2026-12-06", dress);
    ask
      .mockResolvedValueOnce({ candidate_ids: [shirt, jeans, boots].map(String) })
      .mockResolvedValueOnce({ item_ids: [shirt, jeans, boots].map(String), reason: "Simple." });

    await recommendOutfit({ now: NOW, fetchFn: weatherOk });

    expect(call2Text()).not.toContain(`#${tee} `);
    expect(call2Text()).toContain(`#${dress} `);
  });

  it("stops without calling Claude when the weather can't be fetched", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await recommendOutfit({ now: NOW, fetchFn: async () => new Response("down", { status: 503 }) });
    expect(result).toEqual({
      text: "I couldn't get today's weather, so I can't suggest an outfit. Please try again later.",
    });
    expect(ask).not.toHaveBeenCalled();
  });

  it("says what is missing, without calling Claude, when every pair of shoes was worn recently", async () => {
    await wear("2026-12-08", boots);
    await wear("2026-12-09", sneakers);
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk });
    expect(result).toEqual({
      text: "I can't make a complete outfit from what you haven't worn in the last 3 days: no shoes.",
    });
    expect(ask).not.toHaveBeenCalled();
  });

  it("names each missing part clearly when several are missing", async () => {
    await wear("2026-12-08", shirt, tee, jeans, dress, boots, sneakers);
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk });
    expect(result.text).toBe(
      "I can't make a complete outfit from what you haven't worn in the last 3 days: no top and bottom, or a dress; no shoes.",
    );
    expect(ask).not.toHaveBeenCalled();
  });

  it("never offers Claude what the user doesn't want, and starts the reply with the rules", async () => {
    ask
      .mockResolvedValueOnce({ candidate_ids: [dress, boots].map(String) })
      .mockResolvedValueOnce({ item_ids: [dress, boots].map(String), reason: "Easy." });

    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustNot: [{ types: ["jeans"] }] });

    expect(call2Text()).not.toContain(`#${jeans} `);
    expect(call2Text()).toContain(`#${dress} `);
    expect(JSON.stringify(ask.mock.calls[0][1])).not.toContain(`"${jeans}"`); // the ids Claude may answer with
    expect(result.text).toBe("No jeans.\n\nToday in Vancouver it feels like 3 to 9 °C.\n\nEasy.\n\n- green dress\n- brown boots");
  });

  it("names the rule and what is missing, without calling Claude, when a rule leaves no complete outfit", async () => {
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustNot: [{ types: ["shoes"] }] });
    expect(result).toEqual({
      text: "From what you haven't worn in the last 3 days, I can't make a complete outfit with your rules: no shoes. Missing: shoes.",
    });
    expect(ask).not.toHaveBeenCalled();
  });

  it("doesn't blame the rule when the outfit was incomplete without it", async () => {
    await wear("2026-12-08", boots, sneakers);
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustNot: [{ types: ["jeans"] }] });
    expect(result.text).toBe("I can't make a complete outfit from what you haven't worn in the last 3 days: no shoes.");
  });

  it("stops after call 2 when the candidates can't make a complete outfit (no retry)", async () => {
    ask.mockResolvedValueOnce({ candidate_ids: [shirt, jeans].map(String) });
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk });
    expect(result).toEqual({ text: INCOMPLETE });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("shows no outfit when Claude's final pick is incomplete", async () => {
    ask
      .mockResolvedValueOnce({ candidate_ids: [shirt, jeans, boots].map(String) })
      .mockResolvedValueOnce({ item_ids: [shirt, jeans].map(String), reason: "No shoes." });
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk });
    expect(result).toEqual({ text: INCOMPLETE });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(recommendationFiles()).toEqual([]);
  });

  it("shows the rules when no complete outfit was found with them, after call 2 and after call 3", async () => {
    const mustNot = [{ types: ["jeans"] }];
    ask.mockResolvedValueOnce({ candidate_ids: [shirt].map(String) });
    const afterCall2 = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustNot });
    expect(afterCall2).toEqual({ text: `No jeans.\n\n${INCOMPLETE}` });

    ask
      .mockResolvedValueOnce({ candidate_ids: [dress, boots].map(String) })
      .mockResolvedValueOnce({ item_ids: [dress].map(String), reason: "No shoes." });
    const afterCall3 = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustNot });
    expect(afterCall3).toEqual({ text: `No jeans.\n\n${INCOMPLETE}` });
  });
});

describe("recommendOutfit with pieces the user chose", () => {
  const TODAY = "Today in Vancouver it feels like 3 to 9 °C.";
  const choose = async (...ids: number[]) => (await listItems()).filter((i) => ids.includes(i.id));
  /** Claude's answers, in order: the candidates, then one outfit per try. */
  function claudeAnswers(candidates: number[], ...outfits: number[][]) {
    ask.mockResolvedValueOnce({ candidate_ids: candidates.map(String) });
    for (const ids of outfits) ask.mockResolvedValueOnce({ item_ids: ids.map(String), reason: "Nice." });
  }
  const sentIn = (call: number) => JSON.stringify(ask.mock.calls[call][0].filter((b) => b.type === "text"));

  it("offers the chosen piece in the last step even if Claude dropped it, and names it first in the reply", async () => {
    claudeAnswers([jeans, boots], [shirt, jeans, boots]);
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustHave: await choose(shirt) });
    expect(sentIn(1)).toContain(`Candidate ${shirt}: white shirt`);
    expect(result.text).toBe(`With your white shirt.\n\n${TODAY}\n\nNice.\n\n- white shirt\n- blue jeans\n- brown boots`);
    expect(result.image).toBeDefined();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("asks Claude once more when it forgot the piece, and shows the second outfit", async () => {
    claudeAnswers([tee, jeans, boots], [tee, jeans, boots], [shirt, jeans, boots]);
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustHave: await choose(shirt) });
    expect(ask).toHaveBeenCalledTimes(3);
    expect(sentIn(2)).toContain(`Your last answer left out ${shirt} (white shirt)`);
    expect(result.text).toContain("- white shirt");
    expect(result.text).not.toContain("- striped tee");
  });

  it("shows no outfit when Claude forgot one of the pieces twice, and doesn't ask a third time", async () => {
    claudeAnswers([jeans], [tee, jeans, boots], [shirt, jeans, sneakers]);
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustHave: await choose(shirt, boots) });
    expect(result).toEqual({ text: "I couldn't make an outfit with your white shirt and brown boots. Please try again." });
    expect(ask).toHaveBeenCalledTimes(3);
    expect(recommendationFiles()).toEqual([]);
  });

  it("doesn't ask again when the piece is there but the outfit is incomplete", async () => {
    claudeAnswers([jeans, boots], [shirt, jeans]);
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustHave: await choose(shirt) });
    expect(result).toEqual({ text: `With your white shirt.\n\n${INCOMPLETE}` });
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("uses a chosen piece worn yesterday, but no other piece from yesterday", async () => {
    await wear("2026-12-08", shirt, sneakers);
    claudeAnswers([jeans, boots], [shirt, jeans, boots]);
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustHave: await choose(shirt) });
    expect(sentIn(0)).not.toContain(`#${sneakers} `);
    expect(result.text).toContain("- white shirt");
  });

  it("counts a chosen pair of shoes worn yesterday when all other shoes were worn too", async () => {
    await wear("2026-12-08", boots, sneakers);
    claudeAnswers([shirt, jeans], [shirt, jeans, boots]);
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustHave: await choose(boots) });
    expect(result.text).toContain("- brown boots");
  });

  it("keeps a chosen piece that a rule would remove, and applies the rule to everything else", async () => {
    claudeAnswers([jeans, boots], [shirt, jeans, boots]); // shirt and tee have the same type
    const mustNot = [{ types: ["shirt"] }];
    const result = await recommendOutfit({ now: NOW, fetchFn: weatherOk, mustHave: await choose(shirt), mustNot });
    expect(sentIn(0)).not.toContain(`#${tee} `);
    expect(result.text.startsWith(`With your white shirt. No shirt.\n\n${TODAY}`)).toBe(true);
  });
});
