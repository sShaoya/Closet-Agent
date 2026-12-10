// Recommendation collage files (lib/storage.ts), on a temporary data folder.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makeDataDir } from "./helpers/tempData";

const dir = makeDataDir();
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
const { recommendationFile, saveRecommendationCollage } = await import("@/lib/storage");

describe("saveRecommendationCollage", () => {
  it("writes the collage under recommendations/ and returns its file name", () => {
    const name = saveRecommendationCollage(Buffer.from("jpeg"), "2026-12-09");
    expect(name).toMatch(/^2026-12-09-[0-9a-f]{8}\.jpg$/);
    expect(fs.readFileSync(path.join(dir, "recommendations", name), "utf8")).toBe("jpeg");
  });

  it("gives each collage its own name", () => {
    const a = saveRecommendationCollage(Buffer.from("a"), "2026-12-09");
    const b = saveRecommendationCollage(Buffer.from("b"), "2026-12-09");
    expect(a).not.toBe(b);
  });
});

describe("recommendationFile", () => {
  it("finds a saved collage by its name", () => {
    const name = saveRecommendationCollage(Buffer.from("jpeg"), "2026-12-09");
    expect(recommendationFile(name)).toBe(path.join(dir, "recommendations", name));
  });

  it("rejects names that aren't recommendation collages, so they can't reach other files", () => {
    for (const bad of ["../closet.db", "x.png", "2026-12-09-abcdefgh.jpg", "2026-12-09-0123abcd.jpg/..", ""]) {
      expect(recommendationFile(bad)).toBeUndefined();
    }
  });
});
