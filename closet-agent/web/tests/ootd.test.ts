// Outfit photo flow on the server (openspec/specs/outfit-logging/spec.md): analyze and save, against a temporary data
// folder. Claude (askJson) and the person-cropping model are faked: no API calls, no cost.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { insertItem, makeDataDir, setDraftTime } from "./helpers/tempData";

vi.mock("@/lib/llm/client", async (original) => ({ ...(await original<object>()), askJson: vi.fn() }));
vi.mock("@/lib/cutout", () => ({ cropToPerson: vi.fn() }));

const dir = makeDataDir(["shoes", "upper_body/coat", "lower_body/jeans"]);
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
process.env.CLOSET_CACHE_DIR = path.join(dir, ".cache");
const { askJson } = await import("@/lib/llm/client");
const { cropToPerson } = await import("@/lib/cutout");
const { analyzeOotd, finalizeOotd } = await import("@/lib/ootd");
const { POST: finalizeRoute } = await import("@/app/api/ootd/finalize/route");
const { getItem } = await import("@/lib/db/items");
const { saveDraft } = await import("@/lib/storage");
const { localDate } = await import("@/lib/dates");
const { DatabaseSync } = await import("node:sqlite");

const ask = vi.mocked(askJson);
const crop = vi.mocked(cropToPerson);

/** A wardrobe item with a real photo file (the collage and the matching step read it). */
async function itemWithPhoto(category: string, subcategory: string, itemType: string) {
  const id = insertItem(dir, { category, subcategory, tags: { item_type: itemType } });
  const file = path.join(dir, getItem(id)!.imagePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp({ create: { width: 60, height: 60, channels: 3, background: "#336699" } })
    .png()
    .toFile(file);
  return id;
}
const coat = await itemWithPhoto("upper_body", "coat", "wool coat");
const jeans = await itemWithPhoto("lower_body", "jeans", "blue jeans");
const shoes = await itemWithPhoto("shoes", "shoes", "white sneakers");

const photo = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#cccccc" } })
  .jpeg()
  .toBuffer();
const worn = (type: string) => ({ type, item_type: `${type} seen`, colors: ["black"], description: "" });
const isAnalyzeCall = (schema: unknown) => JSON.stringify(schema).includes("is_outfit_photo");

/** Fake Claude: the analysis call returns `analysis`; a match call answers `pick(<candidate ids it was shown>)`.
 * (Match calls run in parallel, so they are answered by their candidates, not by call order.) */
function fakeClaude(analysis: object, pick: (candidateIds: number[]) => number | "none" = () => "none") {
  ask.mockImplementation(async (content, schema) => {
    if (isAnalyzeCall(schema)) return analysis;
    const ids = JSON.stringify(content)
      .match(/Candidate (\d+):/g)!
      .map((t) => Number(t.replace(/\D/g, "")));
    return { match: String(pick(ids)), confidence: "high" };
  });
}
const analyzeCalls = () => ask.mock.calls.filter(([, s]) => isAnalyzeCall(s)).length;
const matchCalls = () => ask.mock.calls.filter(([, s]) => !isAnalyzeCall(s)).length;

const drafts = () =>
  fs.existsSync(path.join(dir, "outfits", "drafts")) ? fs.readdirSync(path.join(dir, "outfits", "drafts")) : [];
const outfitRows = () => {
  const db = new DatabaseSync(path.join(dir, "closet.db"));
  try {
    return db.prepare("SELECT id, worn_on FROM outfits ORDER BY id").all() as { id: number; worn_on: string }[];
  } finally {
    db.close();
  }
};
const itemsOf = (outfitId: number) => {
  const db = new DatabaseSync(path.join(dir, "closet.db"));
  try {
    return (
      db.prepare("SELECT item_id FROM outfit_items WHERE outfit_id = ? ORDER BY item_id").all(outfitId) as { item_id: number }[]
    ).map((r) => r.item_id);
  } finally {
    db.close();
  }
};
const saveRequest = (body: object) =>
  finalizeRoute(new Request("http://test/api/ootd/finalize", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  ask.mockReset();
  crop.mockReset();
  crop.mockResolvedValue(null);
});

describe("analyzeOotd", () => {
  it("not an outfit: replies kindly, saves no draft, makes no matching calls", async () => {
    const before = drafts().length;
    fakeClaude({ is_outfit_photo: false, message_if_not: "Please send a photo of you wearing it.", items: [] });
    expect(await analyzeOotd(photo)).toEqual({ isOutfit: false, message: "Please send a photo of you wearing it." });
    expect(drafts()).toHaveLength(before);
    expect(matchCalls()).toBe(0);
  });

  it("deletes drafts older than 24 hours first, even when Claude fails", async () => {
    const old = saveDraft(photo, {});
    setDraftTime(dir, old, Date.now() / 1000 - 25 * 60 * 60);
    ask.mockRejectedValue(new Error("Claude down"));
    await expect(analyzeOotd(photo)).rejects.toThrow("Claude down");
    expect(drafts().some((f) => f.startsWith(old))).toBe(false);
  });

  it("gives each piece its suggestion, or none when Claude finds no match", async () => {
    fakeClaude({ is_outfit_photo: true, message_if_not: "", items: [worn("upper_body/coat"), worn("shoes")] }, (ids) =>
      ids.includes(coat) ? coat : "none",
    );
    const r = await analyzeOotd(photo);
    if (!r.isOutfit) throw new Error("expected an outfit");
    expect(r.pieces.map((p) => [p.detected.type, p.suggestion?.id ?? null])).toEqual([
      ["upper_body/coat", coat],
      ["shoes", null],
    ]);
    expect(r.pieces[1].alternatives.map((a) => a.id)).toEqual([shoes]); // the picker still offers the candidates
  });

  it("suggests an item for only one piece when two pieces match it", async () => {
    fakeClaude(
      { is_outfit_photo: true, message_if_not: "", items: [worn("lower_body/jeans"), worn("lower_body/jeans")] },
      () => jeans,
    );
    const r = await analyzeOotd(photo);
    if (!r.isOutfit) throw new Error("expected an outfit");
    expect(r.pieces.map((p) => p.suggestion?.id ?? null)).toEqual([jeans, null]);
  });

  it.each([0, 1, 3])("makes 1 + N Claude calls for %i detected pieces (each with candidates)", async (n) => {
    const types = ["upper_body/coat", "lower_body/jeans", "shoes"].slice(0, n);
    fakeClaude({ is_outfit_photo: true, message_if_not: "", items: types.map(worn) });
    await analyzeOotd(photo);
    expect(analyzeCalls()).toBe(1);
    expect(matchCalls()).toBe(n);
  });
});

describe("saving an outfit (finalize route)", () => {
  it("saves exactly the confirmed items for the given date, writes the files, deletes the draft, makes no Claude call", async () => {
    const draftId = saveDraft(photo, {});
    const res = await saveRequest({ draftId, itemIds: [coat, jeans, coat], date: "2026-11-20" });
    const body = await res.json();
    expect(body).toMatchObject({ isSaved: true, collageUrl: expect.stringContaining(String(body.outfitId)) });
    expect(body.text).toMatch(/^Saved your outfit for 2026-11-20 with \*\*2\*\* pieces:/);
    const saved = outfitRows().at(-1)!;
    expect(saved).toEqual({ id: body.outfitId, worn_on: "2026-11-20" });
    expect(itemsOf(saved.id)).toEqual([coat, jeans].sort((a, b) => a - b)); // the duplicate once
    expect(fs.readdirSync(path.join(dir, "outfits")).filter((f) => f.startsWith("2026-11-20"))).toHaveLength(2); // photo + collage
    expect(drafts().some((f) => f.startsWith(draftId))).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });

  it.each([undefined, "20-11-2026", "yesterday"])("saves for today when the date is %s", async (date) => {
    const draftId = saveDraft(photo, {});
    const body = await (await saveRequest({ draftId, itemIds: [shoes], date })).json();
    expect(body.isSaved).toBe(true);
    expect(outfitRows().at(-1)!.worn_on).toBe(localDate());
  });

  it("refuses a draft older than 24 hours without saving anything", async () => {
    const draftId = saveDraft(photo, {});
    setDraftTime(dir, draftId, Date.now() / 1000 - 25 * 60 * 60);
    const rowsBefore = outfitRows().length;
    const filesBefore = fs.readdirSync(path.join(dir, "outfits"));
    expect(await finalizeOotd(draftId, [shoes], "2026-11-22")).toEqual({
      isSaved: false,
      message: "This outfit photo has expired. Please send it again.",
    });
    expect(outfitRows()).toHaveLength(rowsBefore);
    expect(fs.readdirSync(path.join(dir, "outfits"))).toEqual(filesBefore);
  });

  it("uses the full photo when cropping fails, and still saves", async () => {
    crop.mockRejectedValue(new Error("model missing"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const draftId = saveDraft(photo, {});
    const r = await finalizeOotd(draftId, [shoes], "2026-11-21");
    expect(r.isSaved).toBe(true);
    expect(crop).toHaveBeenCalledOnce();
    expect(outfitRows().at(-1)!.worn_on).toBe("2026-11-21");
  });
});
