// GET /api/photos/:id on a temporary data folder: how long the browser may keep the photo.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { makeDataDir, tagsFor, testQuery } from "./helpers/tempData";

const dir = makeDataDir(["upper_body/coat"]);
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
process.env.CLOSET_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "closet-photo-route-"));
const { GET } = await import("@/app/api/photos/[id]/route");

const CHECKSUM = "7b02".padEnd(64, "a");
const imagePath = "wardrobe/upper_body/coat/coat.png";
await sharp({ create: { width: 40, height: 40, channels: 3, background: "navy" } })
  .png()
  .toFile(path.join(dir, imagePath));
const [{ id }] = await testQuery<{ id: number }>(
  "INSERT INTO items (image_path, folder_category, folder_subcategory, category, subcategory, tags, checksum)" +
    " VALUES ($1, 'upper_body', 'coat', 'upper_body', 'coat', $2, $3) RETURNING id",
  [imagePath, JSON.stringify(tagsFor("upper_body", "coat")), CHECKSUM],
);

const cacheControl = async (query: string) => {
  const res = await GET(new Request(`http://x/api/photos/${id}?w=160${query}`), { params: Promise.resolve({ id: String(id) }) });
  expect(res.status).toBe(200);
  return res.headers.get("Cache-Control");
};

describe("GET /api/photos/:id cache time", () => {
  it("lets the browser keep the current version for a year: a new photo comes with a new address", async () => {
    expect(await cacheControl(`&v=${CHECKSUM.slice(0, 16)}`)).toBe("private, max-age=31536000, immutable");
  });

  it("keeps the old one day without a version or with an old one (a page opened before the import)", async () => {
    expect(await cacheControl("")).toBe("private, max-age=86400");
    expect(await cacheControl("&v=0000aaaaaaaaaaaa")).toBe("private, max-age=86400");
  });
});
