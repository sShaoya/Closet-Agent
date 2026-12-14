// Recommendation collage files (lib/storage), on a temporary data folder.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makeDataDir } from "./helpers/tempData";

const dir = makeDataDir();
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
const { readRecommendation, saveRecommendationCollage } = await import("@/lib/storage");

describe("saveRecommendationCollage", () => {
  it("writes the collage under recommendations/ and returns its file name", async () => {
    const name = await saveRecommendationCollage(Buffer.from("jpeg"), "2026-12-09");
    expect(name).toMatch(/^2026-12-09-[0-9a-f]{8}\.jpg$/);
    expect(fs.readFileSync(path.join(dir, "recommendations", name), "utf8")).toBe("jpeg");
  });

  it("gives each collage its own name", async () => {
    const a = await saveRecommendationCollage(Buffer.from("a"), "2026-12-09");
    const b = await saveRecommendationCollage(Buffer.from("b"), "2026-12-09");
    expect(a).not.toBe(b);
  });
});

describe("readRecommendation", () => {
  it("finds a saved collage by its name", async () => {
    const name = await saveRecommendationCollage(Buffer.from("jpeg"), "2026-12-09");
    expect(await readRecommendation(name)).toEqual(Buffer.from("jpeg"));
  });

  it("rejects names that aren't recommendation collages, so they can't reach other files", async () => {
    fs.writeFileSync(path.join(dir, "secret.txt"), "no");
    for (const bad of ["../secret.txt", "x.png", "2026-12-09-abcdefgh.jpg", "2026-12-09-0123abcd.jpg/..", ""]) {
      expect(await readRecommendation(bad)).toBeUndefined();
    }
  });
});
