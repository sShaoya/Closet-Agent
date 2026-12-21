// The outfit eval's run (lib/outfitEval.ts runPhoto, scoreSavedRun): the app's real step functions on a throwaway
// data folder, with Claude (askJson) faked: no API calls, no cost.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeDataDir, makeItem } from "./helpers/tempData";

const dataDir = makeDataDir();
const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "closet-eval-cache-"));
process.env.CLOSET_DATA_DIR = dataDir;
process.env.CLOSET_CACHE_DIR = cacheDir;

vi.mock("@/lib/llm/client", async (original) => ({ ...(await original<object>()), askJson: vi.fn() }));
const { askJson } = await import("@/lib/llm/client");
const { analyzeOutfit, matchItem } = await import("@/lib/llm/outfit");
const { runPhoto, scoreSavedRun } = await import("@/lib/outfitEval");
const ask = vi.mocked(askJson);

const jeans = { ...makeItem(41, "lower_body", "jeans"), name: "a.png" };
const otherJeans = { ...makeItem(42, "lower_body", "jeans"), name: "b.png" };
const photo = Buffer.from("outfit photo");
const realSteps = { analyzeOutfit, matchItem, tokens: () => ({ input: 0, output: 0 }) };

beforeEach(async () => {
  ask.mockReset();
  for (const i of [jeans, otherJeans]) {
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#123" } })
      .png()
      .toBuffer();
    fs.writeFileSync(path.join(dataDir, "wardrobe", i.name), png);
  }
});

const analysis = {
  is_outfit_photo: true,
  message_if_not: "",
  items: [{ type: "lower_body/jeans", item_type: "jeans", colors: ["blue"], description: "straight" }],
};

describe("runPhoto", () => {
  it("case 9: runs the app's steps on the given folder's photos and writes nothing there (only the cache)", async () => {
    ask.mockResolvedValueOnce(analysis).mockResolvedValueOnce({ match: "42", confidence: "medium", reason: "" });
    const before = fs.readdirSync(dataDir, { recursive: true }).sort();

    const answer = await runPhoto(photo, "outfit-001.jpg", [jeans, otherJeans], ["lower_body/jeans"], realSteps);

    expect(answer.pieces).toEqual([
      { type: "lower_body/jeans", colors: ["blue"], lookalikes: [41, 42], picked: 42, confidence: "medium" },
    ]);
    expect(answer.error).toBeUndefined();
    expect(fs.readdirSync(dataDir, { recursive: true }).sort()).toEqual(before); // no database, draft or outfit
    expect(fs.readdirSync(cacheDir).length).toBeGreaterThan(0); // the look-alike photos were read from the folder
  });

  it("records tokens and seconds for the photo", async () => {
    let calls = 0;
    const steps = {
      analyzeOutfit: async () => ({ ...analysis, items: [] }),
      matchItem,
      tokens: () => ({ input: 1000 * ++calls, output: 10 * calls }),
    };
    const answer = await runPhoto(photo, "outfit-001.jpg", [jeans], ["lower_body/jeans"], steps);
    expect(answer.tokens).toEqual({ input: 1000, output: 10 });
    expect(answer.seconds).toBeGreaterThanOrEqual(0);
  });

  it("case 10: a failed Claude call is recorded as the photo's error, not thrown", async () => {
    const steps = { ...realSteps, analyzeOutfit: async () => Promise.reject(new Error("overloaded")) };
    const answer = await runPhoto(photo, "outfit-002.jpg", [jeans], ["lower_body/jeans"], steps);
    expect(answer).toMatchObject({ photo: "outfit-002.jpg", pieces: [], error: "overloaded" });
  });

  it("a photo Claude says is not an outfit: no pieces, no error", async () => {
    ask.mockResolvedValueOnce({ is_outfit_photo: false, message_if_not: "a cat", items: [] });
    const answer = await runPhoto(photo, "outfit-003.jpg", [jeans], ["lower_body/jeans"], realSteps);
    expect([answer.pieces, answer.error]).toEqual([[], undefined]);
  });
});

describe("scoreSavedRun", () => {
  it("case 18: scores a saved run without calling Claude", () => {
    ask.mockImplementation(() => {
      throw new Error("Claude must not be called");
    });
    const run = {
      model: "claude-haiku-5-5",
      set: "test" as const,
      answers: [
        {
          photo: "t.jpg",
          pieces: [{ type: "lower_body/jeans", colors: ["blue"], lookalikes: [42], picked: 42, confidence: "high" }],
          tokens: { input: 0, output: 0 },
          seconds: 1,
        },
      ],
    };
    const labels = {
      "d.jpg": { items: [{ id: 41 }], split: "dev" as const },
      "t.jpg": { items: [{ id: 42 }], split: "test" as const },
    };
    const lines = scoreSavedRun(run, labels, [jeans, otherJeans]);
    expect(lines).toContain("Recall (worn items the app found): 1/1 (100%)");
    expect(lines).toContain("Recall, items never seen in dev: 1/1 (100%)"); // on test: item 42 is in no dev photo
    expect(ask).not.toHaveBeenCalled();
  });
});
