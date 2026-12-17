// GET /api/drafts/:id/photo (openspec outfit-logging, "Open a sent photo at full size"): a sent photo at full size
// for 24 hours, then an "expired" page. Against a temporary data folder; no Claude calls.
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { makeDataDir } from "./helpers/tempData";

const dir = makeDataDir([]);
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
process.env.CLOSET_CACHE_DIR = path.join(dir, ".cache");
const { saveDraft } = await import("@/lib/storage");
const { GET } = await import("@/app/api/drafts/[id]/photo/route");

const photo = await sharp({ create: { width: 30, height: 40, channels: 3, background: "#cccccc" } })
  .jpeg()
  .toBuffer();
const open = (id: string) => GET(new Request(`http://test/api/drafts/${id}/photo`), { params: Promise.resolve({ id }) });

async function expectExpiredPage(res: Response) {
  expect(res.status).toBe(410);
  expect(res.headers.get("Content-Type")).toMatch(/^text\/html/);
  expect(await res.text()).toContain("This photo has expired");
}

describe("GET /api/drafts/:id/photo", () => {
  it("a fresh draft: the photo exactly as it was saved", async () => {
    const id = await saveDraft(photo, {});
    const res = await open(id);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(Buffer.from(await res.arrayBuffer()).equals(photo)).toBe(true);
  });

  it("a draft older than 24 hours: the expired page", async () => {
    await expectExpiredPage(await open(await saveDraft(photo, {}, Date.now() - 25 * 60 * 60 * 1000)));
  });

  it("an unknown id: the expired page", async () => {
    await expectExpiredPage(await open("zzzzzzzz-00000000"));
  });

  it("an id that isn't a draft id: the expired page", async () => {
    await expectExpiredPage(await open("../outfits/x"));
    await expectExpiredPage(await open("a".repeat(41)));
  });
});
