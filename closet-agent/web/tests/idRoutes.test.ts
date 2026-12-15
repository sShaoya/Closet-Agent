// The /api/.../:id routes on a temporary data folder: an id that isn't a database id is "not found", not a crash.
// (Postgres rejects NaN, fractions and numbers past INTEGER as query parameters; SQLite just found no row.)
import { describe, expect, it } from "vitest";
import { makeDataDir } from "./helpers/tempData";

process.env.CLOSET_DATA_DIR = makeDataDir(); // read when lib/paths loads, so import after this line
const { parseId } = await import("@/lib/ids");
const ROUTES = {
  photo: (await import("@/app/api/photos/[id]/route")).GET,
  outfitPhoto: (await import("@/app/api/outfits/[id]/photo/route")).GET,
  collage: (await import("@/app/api/outfits/[id]/collage/route")).GET,
};

const BAD_IDS = ["abc", "1.5", "0", "-1", "99999999999", "", "1e3"];

describe("parseId", () => {
  it("accepts a positive whole number that fits in an INTEGER column", () => {
    expect(parseId("1")).toBe(1);
    expect(parseId("2147483647")).toBe(2147483647);
  });

  it("rejects anything else", () => {
    for (const id of [...BAD_IDS, "2147483648", " 1", "01x"]) expect([id, parseId(id)]).toEqual([id, null]);
  });
});

describe("GET /api/.../:id with an id that can't exist", () => {
  it("answers 404 on every id route", async () => {
    for (const [name, GET] of Object.entries(ROUTES)) {
      for (const id of BAD_IDS) {
        const res = await GET(new Request(`http://x/api/${id}`), { params: Promise.resolve({ id }) });
        expect([name, id, res.status]).toEqual([name, id, 404]);
      }
    }
  });
});
