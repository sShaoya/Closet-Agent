// Outfit photo flow on the server (openspec/specs/outfit-logging/spec.md): analyze and save, against a temporary data
// folder. Claude (askJson) and the person-cropping model are faked: no API calls, no cost.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { insertItem, makeDataDir, testQuery } from "./helpers/tempData";
import { wardrobeKey } from "@/lib/wardrobe";

vi.mock("@/lib/llm/client", async (original) => ({ ...(await original<object>()), askJson: vi.fn() }));
vi.mock("@/lib/cutout", () => ({ cropToPerson: vi.fn() }));

const dir = makeDataDir();
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
process.env.CLOSET_CACHE_DIR = path.join(dir, ".cache");
const { askJson } = await import("@/lib/llm/client");
const { cropToPerson } = await import("@/lib/cutout");
const { analyzeOotd, finalizeOotd } = await import("@/lib/ootd");
const { POST: finalizeRoute } = await import("@/app/api/ootd/finalize/route");
const { POST: analyzeRoute } = await import("@/app/api/ootd/route");
const { getItem } = await import("@/lib/db/items");
const { closeDb } = await import("@/lib/db/connection");
const { deleteOldDrafts, loadDraft, saveDraft } = await import("@/lib/storage");
const { localDate } = await import("@/lib/dates");

const ask = vi.mocked(askJson);
const crop = vi.mocked(cropToPerson);

/** A wardrobe item with a real photo file (the collage and the matching step read it). */
async function itemWithPhoto(category: string, subcategory: string, itemType: string) {
  const id = await insertItem(dir, { category, subcategory, tags: { item_type: itemType } });
  const file = path.join(dir, wardrobeKey((await getItem(id))!));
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
const outfitRows = () => testQuery<{ id: number; worn_on: string }>("SELECT id, worn_on FROM outfits ORDER BY id");
const itemsOf = async (outfitId: number) =>
  (
    await testQuery<{ item_id: number }>("SELECT item_id FROM outfit_items WHERE outfit_id = $1 ORDER BY item_id", [outfitId])
  ).map((r) => r.item_id);
const outfitFiles = () =>
  fs
    .readdirSync(path.join(dir, "outfits"))
    .filter((f) => f !== "drafts")
    .sort();
const saveRequest = (body: object) =>
  finalizeRoute(new Request("http://test/api/ootd/finalize", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  ask.mockReset();
  crop.mockReset();
  crop.mockResolvedValue(null);
});

describe("analyzeOotd", () => {
  it("not an outfit: replies kindly, keeps a draft so the photo opens, makes no matching calls", async () => {
    fakeClaude({ is_outfit_photo: false, message_if_not: "Please send a photo of you wearing it.", items: [] });
    const r = await analyzeOotd(photo);
    expect(r).toEqual({ isOutfit: false, message: "Please send a photo of you wearing it.", draftId: expect.any(String) });
    const draft = await loadDraft(r.draftId); // read back from its file
    expect(draft?.photo.equals(photo)).toBe(true);
    expect(draft?.meta).toMatchObject({ isOutfit: false });
    expect(analyzeCalls()).toBe(1);
    expect(matchCalls()).toBe(0);
  });

  it("the route returns draftId for a photo that isn't an outfit", async () => {
    fakeClaude({ is_outfit_photo: false, message_if_not: "Please send a photo of you wearing it.", items: [] });
    const res = await analyzeRoute(
      new Request("http://test/api/ootd", { method: "POST", body: JSON.stringify({ image: photo.toString("base64") }) }),
    );
    expect(await res.json()).toEqual({
      isOutfit: false,
      text: "Please send a photo of you wearing it.",
      draftId: expect.any(String),
    });
  });

  it("clean-up deletes the old kept copy of a saved outfit, and keeps its photo and collage", async () => {
    const draftId = await saveDraft(photo, {});
    expect((await finalizeOotd(draftId, [shoes], "2026-11-23")).isSaved).toBe(true);
    const outfitFilesBefore = outfitFiles().filter((f) => f.startsWith("2026-11-23"));
    expect(outfitFilesBefore).toHaveLength(2); // photo + collage
    await deleteOldDrafts(Date.now() + 25 * 60 * 60 * 1000); // the clean-up, run 25 hours later
    expect(drafts().some((f) => f.startsWith(draftId))).toBe(false);
    expect(outfitFiles().filter((f) => f.startsWith("2026-11-23"))).toEqual(outfitFilesBefore);
  });

  it("deletes drafts older than 24 hours first, even when Claude fails", async () => {
    const old = await saveDraft(photo, {}, Date.now() - 25 * 60 * 60 * 1000);
    ask.mockRejectedValue(new Error("Claude down"));
    await expect(analyzeOotd(photo)).rejects.toThrow("Claude down");
    expect(drafts().some((f) => f.startsWith(old))).toBe(false);
  });

  // The phone already sends an upright JPEG of at most 1568 px (lib/shrinkPhoto.ts): saving it again would only lose
  // detail (#9). The saved draft is read back from its file.
  it("keeps an upload that is already an upright JPEG of at most 1568 px byte for byte (no second save)", async () => {
    fakeClaude({ is_outfit_photo: true, message_if_not: "", items: [worn("shoes")] });
    const noise = Buffer.alloc(1176 * 1568 * 3).map(() => Math.floor(Math.random() * 256)); // detail a re-save would change
    const upload = await sharp(noise, { raw: { width: 1176, height: 1568, channels: 3 } })
      .jpeg({ quality: 88 })
      .toBuffer();
    const r = await analyzeOotd(upload);
    if (!r.isOutfit) throw new Error("expected an outfit");
    expect((await loadDraft(r.draftId))!.photo.equals(upload)).toBe(true);
  });

  it("shrinks a bigger upload to 1568 px and turns a sideways one upright", async () => {
    fakeClaude({ is_outfit_photo: true, message_if_not: "", items: [worn("shoes")] });
    const sideways = await sharp({ create: { width: 2000, height: 1500, channels: 3, background: "#8899aa" } })
      .withMetadata({ orientation: 6 }) // "turn 90° when showing": upright it is 1500 x 2000
      .jpeg()
      .toBuffer();
    const r = await analyzeOotd(sideways);
    if (!r.isOutfit) throw new Error("expected an outfit");
    const saved = await sharp((await loadDraft(r.draftId))!.photo).metadata();
    expect([saved.width, saved.height, saved.orientation ?? 1]).toEqual([1176, 1568, 1]);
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
  it("saves exactly the confirmed items for the given date, writes the files, keeps the draft, makes no Claude call", async () => {
    const draftId = await saveDraft(photo, {});
    const res = await saveRequest({ draftId, itemIds: [coat, jeans, coat], date: "2026-11-20" });
    const body = await res.json();
    expect(body).toMatchObject({ isSaved: true, collageUrl: expect.stringContaining(String(body.outfitId)) });
    expect(body.text).toMatch(/^Saved your outfit for 2026-11-20 with \*\*2\*\* pieces:/);
    const saved = (await outfitRows()).at(-1)!;
    expect(saved).toEqual({ id: body.outfitId, worn_on: "2026-11-20" });
    expect(await itemsOf(saved.id)).toEqual([coat, jeans].sort((a, b) => a - b)); // the duplicate once
    expect(fs.readdirSync(path.join(dir, "outfits")).filter((f) => f.startsWith("2026-11-20"))).toHaveLength(2); // photo + collage
    expect(await loadDraft(draftId)).toBeDefined(); // kept 24 h so the photo still opens from the chat
    expect(ask).not.toHaveBeenCalled();
  });

  it.each([undefined, "20-11-2026", "yesterday"])("saves for today when the date is %s", async (date) => {
    const draftId = await saveDraft(photo, {});
    const body = await (await saveRequest({ draftId, itemIds: [shoes], date })).json();
    expect(body.isSaved).toBe(true);
    expect((await outfitRows()).at(-1)!.worn_on).toBe(localDate());
  });

  it("refuses a draft older than 24 hours without saving anything", async () => {
    const draftId = await saveDraft(photo, {}, Date.now() - 25 * 60 * 60 * 1000);
    const rowsBefore = (await outfitRows()).length;
    const filesBefore = fs.readdirSync(path.join(dir, "outfits"));
    expect(await finalizeOotd(draftId, [shoes], "2026-11-22")).toEqual({
      isSaved: false,
      message: "This outfit photo has expired. Please send it again.",
    });
    expect(await outfitRows()).toHaveLength(rowsBefore);
    expect(fs.readdirSync(path.join(dir, "outfits"))).toEqual(filesBefore);
  });

  it("the same request again returns the saved outfit and saves nothing", async () => {
    const draftId = await saveDraft(photo, {});
    const body = { draftId, itemIds: [coat, jeans], date: "2026-11-20" };
    const first = await (await saveRequest(body)).json();
    const rowsAfterFirst = (await outfitRows()).length;
    const filesAfterFirst = outfitFiles();
    const again = await (await saveRequest(body)).json();
    expect(again).toMatchObject({ isSaved: true, outfitId: first.outfitId });
    expect(await outfitRows()).toHaveLength(rowsAfterFirst);
    expect(outfitFiles()).toEqual(filesAfterFirst);
    expect(ask).not.toHaveBeenCalled();
  });

  it("the same items in another order, one repeated, count as the same request", async () => {
    const draftId = await saveDraft(photo, {});
    const first = await finalizeOotd(draftId, [coat, jeans], "2026-11-20");
    const again = await finalizeOotd(draftId, [jeans, coat, jeans], "2026-11-20");
    expect(again).toMatchObject({ isSaved: true, outfitId: first.isSaved && first.outfitId });
  });

  it("other items for a saved photo: refused, nothing changes", async () => {
    const draftId = await saveDraft(photo, {});
    const first = await finalizeOotd(draftId, [coat, jeans], "2026-11-20");
    const id = first.isSaved ? first.outfitId : -1;
    const rows = (await outfitRows()).length;
    expect(await finalizeOotd(draftId, [shoes], "2026-11-20")).toEqual({
      isSaved: false,
      message: "This photo was already saved with different items.",
    });
    expect(await itemsOf(id)).toEqual([coat, jeans].sort((a, b) => a - b));
    expect(await outfitRows()).toHaveLength(rows);
  });

  it("another date for a saved photo: refused, nothing changes", async () => {
    const draftId = await saveDraft(photo, {});
    await finalizeOotd(draftId, [coat], "2026-11-20");
    const rows = await outfitRows();
    expect(await finalizeOotd(draftId, [coat], "2026-11-21")).toEqual({
      isSaved: false,
      message: "This photo was already saved with a different date.",
    });
    expect(await outfitRows()).toEqual(rows);
  });

  it("a photo that isn't an outfit can't be saved as one", async () => {
    const draftId = await saveDraft(photo, { isOutfit: false });
    const rows = (await outfitRows()).length;
    expect(await finalizeOotd(draftId, [shoes], "2026-11-20")).toEqual({
      isSaved: false,
      message: "This photo isn't an outfit, so it can't be saved.",
    });
    expect(await outfitRows()).toHaveLength(rows);
  });

  it("two identical requests at the same moment save one outfit", async () => {
    const draftId = await saveDraft(photo, {});
    const [a, b] = await Promise.all([
      finalizeOotd(draftId, [coat, jeans], "2026-11-20"),
      finalizeOotd(draftId, [coat, jeans], "2026-11-20"),
    ]);
    expect(a).toMatchObject({ isSaved: true });
    expect(b).toMatchObject({ isSaved: true, outfitId: a.isSaved && a.outfitId });
    await closeDb(); // read back through a new connection
    const [{ n }] = await testQuery<{ n: number }>("SELECT count(*)::int AS n FROM outfits WHERE draft_id = $1", [draftId]);
    expect(n).toBe(1);
  });

  it("two requests at the same moment with other items: one saved, one refused", async () => {
    const draftId = await saveDraft(photo, {});
    const results = await Promise.all([
      finalizeOotd(draftId, [coat], "2026-11-20"),
      finalizeOotd(draftId, [shoes], "2026-11-20"),
    ]);
    expect(results.filter((r) => r.isSaved)).toHaveLength(1);
    expect(results.find((r) => !r.isSaved)).toEqual({
      isSaved: false,
      message: "This photo was already saved with different items.",
    });
  });

  it("uses the full photo when cropping fails, and still saves", async () => {
    crop.mockRejectedValue(new Error("model missing"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const draftId = await saveDraft(photo, {});
    const r = await finalizeOotd(draftId, [shoes], "2026-11-21");
    expect(r.isSaved).toBe(true);
    expect(crop).toHaveBeenCalledOnce();
    expect((await outfitRows()).at(-1)!.worn_on).toBe("2026-11-21");
  });
});
