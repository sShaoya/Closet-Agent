// The outfit eval's scoring (lib/outfitEval.ts): pure functions over saved answers, no Claude calls.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  type OutfitLabel,
  type PhotoAnswer,
  type Piece,
  report,
  scorePhoto,
  setOf,
  splitLabelsFile,
  splitPhotos,
  type WornItem,
  wornItems,
} from "@/lib/outfitEval";

const BLACK_JEANS: WornItem = { id: 7, category: "lower_body", subcategory: "jeans", colors: ["black"] };
const WHITE_TEE: WornItem = { id: 3, category: "upper_body", subcategory: "t-shirt", colors: ["white"] };

function piece(p: Partial<Piece>): Piece {
  return { type: "lower_body/jeans", colors: ["black"], lookalikes: [], picked: null, confidence: "high", ...p };
}
function answer(pieces: Piece[]): PhotoAnswer {
  return { photo: "outfit-001.jpg", pieces, tokens: { input: 0, output: 0 }, seconds: 1 };
}

describe("scorePhoto", () => {
  it("case 11: wrong main colour in step 1 and not among the look-alikes: counted at both steps", () => {
    const s = scorePhoto(answer([piece({ colors: ["blue"], lookalikes: [20, 21], picked: 20 })]), [BLACK_JEANS]);
    expect(s.items[0]).toMatchObject({ id: 7, step1Sub: true, step1Color: false, inList: false, place: null });
    expect(s.items[0]).toMatchObject({ picked: false, found: false, missed: false });
  });

  it("case 12: in the look-alikes at place 9, another item picked: in list, not picked, the other is an extra pick", () => {
    const lookalikes = [20, 21, 22, 23, 24, 25, 26, 27, 7];
    const s = scorePhoto(answer([piece({ lookalikes, picked: 20 })]), [BLACK_JEANS]);
    expect(s.items[0]).toMatchObject({ inList: true, place: 9, picked: false, found: false });
    expect(s.extraPicks).toEqual([20]);
  });

  it("case 13: seen but named with the wrong subcategory (jeans called pants): named, subcategory wrong", () => {
    const s = scorePhoto(answer([piece({ type: "lower_body/pants", lookalikes: [30], picked: 30 })]), [BLACK_JEANS]);
    expect(s.items[0]).toMatchObject({ id: 7, missed: false, step1Sub: false, step1Color: true, inList: false, picked: false });
  });

  it("case 13: no piece of the item's category at all: missed by step 1", () => {
    const s = scorePhoto(answer([piece({ type: "upper_body/t-shirt", lookalikes: [30], picked: 30 })]), [BLACK_JEANS]);
    expect(s.items[0]).toMatchObject({ id: 7, missed: true, step1Sub: false, step1Color: false, inList: false });
  });

  it("a same-category piece already paired with another item is not used twice", () => {
    const pieces = [piece({ lookalikes: [7], picked: 7 })]; // the one jeans piece belongs to the black jeans
    const blueJeans: WornItem = { id: 8, category: "lower_body", subcategory: "jeans", colors: ["blue"] };
    const s = scorePhoto(answer(pieces), [BLACK_JEANS, blueJeans]);
    expect(s.items.map((i) => [i.id, i.missed])).toEqual([
      [7, false],
      [8, true],
    ]);
  });

  it("case 14: an extra piece picking an item not worn: extra pick, the worn item still found", () => {
    const s = scorePhoto(
      answer([piece({ lookalikes: [7], picked: 7 }), piece({ type: "accessories/scarves", lookalikes: [50], picked: 50 })]),
      [BLACK_JEANS],
    );
    expect(s.items[0]).toMatchObject({ picked: true, found: true });
    expect(s.extraPicks).toEqual([50]);
  });

  it("case 15: pairing prefers the piece that picked the item, then the one whose look-alikes hold it", () => {
    const blueJeans: WornItem = { id: 8, category: "lower_body", subcategory: "jeans", colors: ["blue"] };
    const pieces = [
      piece({ colors: ["blue"], lookalikes: [7, 8], picked: null }), // first jeans piece: holds both, picks none
      piece({ colors: ["black"], lookalikes: [8, 7], picked: 7 }), // second: picked the black jeans
    ];
    const s = scorePhoto(answer(pieces), [BLACK_JEANS, blueJeans]);
    expect(s.items.map((i) => [i.id, i.picked, i.step1Color, i.place])).toEqual([
      [7, true, true, 2], // paired with the piece that picked it
      [8, false, true, 2], // then with the remaining piece whose look-alikes hold it
    ]);
  });

  it("the app's rules: a low-confidence pick is not suggested, and one item is suggested at most once", () => {
    const s = scorePhoto(
      answer([
        piece({ lookalikes: [7], picked: 7, confidence: "low" }),
        piece({ type: "upper_body/t-shirt", colors: ["white"], lookalikes: [3, 9], picked: 9 }),
        piece({ type: "upper_body/t-shirt", colors: ["white"], lookalikes: [9], picked: 9 }),
      ]),
      [BLACK_JEANS, WHITE_TEE],
    );
    expect(s.items[0]).toMatchObject({ id: 7, picked: true, found: false }); // Claude was right, but said "low"
    expect(s.extraPicks).toEqual([9]); // suggested once, not twice
  });

  it("a failed photo: every worn item missed, nothing suggested", () => {
    const s = scorePhoto({ ...answer([]), error: "overloaded" }, [BLACK_JEANS]);
    expect(s.items[0]).toMatchObject({ missed: true, found: false });
    expect(s.extraPicks).toEqual([]);
  });
});

describe("report", () => {
  const items = [
    { id: 7, category: "lower_body", subcategory: "jeans", tags: { colors: ["black"] } },
    { id: 3, category: "upper_body", subcategory: "t-shirt", tags: { colors: ["white"] } },
  ];
  const labels = {
    "a.jpg": { items: [{ id: 7 }, { id: 3 }] },
    "b.jpg": { items: [{ id: 7 }] },
  };
  const a: PhotoAnswer = {
    photo: "a.jpg",
    pieces: [
      piece({ lookalikes: [7], picked: 7, confidence: "high" }),
      piece({ type: "upper_body/t-shirt", colors: ["white"], lookalikes: [9, 3], picked: 9, confidence: "low" }),
    ],
    tokens: { input: 1_000_000, output: 100_000 },
    seconds: 4,
  };
  const b: PhotoAnswer = { photo: "b.jpg", pieces: [], tokens: { input: 0, output: 0 }, seconds: 2, error: "overloaded" };

  it("shows recall and precision with counts, and counts the failed photo", () => {
    const lines = report([a, b], labels, items, { model: "claude-opus-5-5" });
    expect(lines).toContain("Photos: 2 (1 failed)");
    expect(lines).toContain("Recall (worn items the app found): 1/3 (33%)");
    expect(lines).toContain("Precision (suggested items that were worn): 1/1 (100%)");
  });

  it("case 16: right-rate per confidence uses the raw pick, also for low", () => {
    const lines = report([a, b], labels, items, { model: "claude-opus-5-5" });
    expect(lines).toContain("  high: 1/1 right (100%)");
    expect(lines).toContain("  low: 0/1 right (0%)");
  });

  it("per step: named, subcategory, colour, in the look-alikes with its place, picked", () => {
    const lines = report([a], { "a.jpg": labels["a.jpg"] }, items, { model: "claude-opus-5-5" });
    expect(lines).toContain(
      "Step 1, seen (a piece in its category): 2/2 (100%) | subcategory right: 2/2 (100%) | main colour right: 2/2 (100%)",
    );
    expect(lines).toContain("Step 2, among the look-alikes: 2/2 (100%) | places: 1, 2");
    expect(lines).toContain("Step 3, picked when among the look-alikes: 1/2 (50%)");
  });

  it("case 20: dollars and seconds per photo from tokens and the model's prices", () => {
    const lines = report([a], { "a.jpg": labels["a.jpg"] }, items, { model: "claude-opus-5-5" });
    expect(lines).toContain("Per photo: $6.00, 4.0 s");
    expect(report([a], { "a.jpg": labels["a.jpg"] }, items, { model: "made-up" })).toContain(
      "Per photo: $? (no price for made-up), 4.0 s",
    );
  });

  it("shows a cost under 10 cents with 4 decimals (Haiku is about $0.003 per photo, not $0.00)", () => {
    const cheap = { ...a, tokens: { input: 24_000, output: 1_200 } };
    expect(report([cheap], { "a.jpg": labels["a.jpg"] }, items, { model: "claude-haiku-5-5" })).toContain(
      "Per photo: $0.0030, 4.0 s",
    );
  });

  it("stops when a run's photo has no label, instead of scoring it as wearing nothing", () => {
    expect(() => report([a], {}, items, { model: "claude-haiku-5-5" })).toThrow("a.jpg has no label");
  });

  it("case 19: on test, recall for the items worn in no dev photo", () => {
    const lines = report([a], { "a.jpg": labels["a.jpg"] }, items, { model: "claude-opus-5-5", devItemIds: new Set([7]) });
    expect(lines).toContain("Recall, items never seen in dev: 0/1 (0%)");
    expect(report([a], { "a.jpg": labels["a.jpg"] }, items, { model: "claude-opus-5-5" }).join("\n")).not.toContain("never seen");
  });
});

describe("wornItems", () => {
  const jeans = { id: 7, category: "lower_body", subcategory: "jeans", tags: { colors: ["black"] } };
  it("gives each labeled item with its wardrobe tags", () => {
    expect(wornItems({ items: [{ id: 7 }] }, new Map([[7, jeans]]))).toEqual([BLACK_JEANS]);
  });
  it("stops when a labeled item is not in the snapshot, instead of quietly scoring without it", () => {
    expect(() => wornItems({ items: [{ id: 99 }] }, new Map([[7, jeans]]))).toThrow("item 99");
  });
});

describe("splitPhotos", () => {
  const subs = ["jeans", "pants", "shorts", "skirts"];
  const items = new Map(
    subs.map((s, i) => [i + 1, { id: i + 1, category: "lower_body", subcategory: s, tags: { colors: ["black"] } }]),
  );
  // 31 photos like the real ones: 7 saved in the app ("outfit N"), 24 from the labeling page
  const labels: Record<string, OutfitLabel> = Object.fromEntries(
    Array.from({ length: 31 }, (_, k) => [
      `outfit-${String(k + 1).padStart(3, "0")}.jpg`,
      { items: [{ id: (k % 4) + 1 }], source: k < 7 ? `outfit ${k + 1}` : "page" },
    ]),
  );

  it("case 6: the app photos go to dev, every photo gets a set, dev holds about half", () => {
    const split = splitPhotos(labels, items, { seed: 1, tries: 1000 });
    expect(Object.keys(split).sort()).toEqual(Object.keys(labels).sort());
    for (let k = 1; k <= 7; k++) expect(split[`outfit-00${k}.jpg`]).toBe("dev");
    const dev = Object.values(split).filter((s) => s === "dev").length;
    expect(dev).toBeGreaterThanOrEqual(14);
    expect(dev).toBeLessThanOrEqual(17);
  });

  it("case 6: keeps the try with the most similar mix of subcategories", () => {
    const split = splitPhotos(labels, items, { seed: 1, tries: 1000 });
    const countIn = (set: string, sub: string) =>
      Object.entries(split).filter(([p, s]) => s === set && items.get(labels[p].items[0].id)?.subcategory === sub).length;
    for (const sub of subs) expect(Math.abs(countIn("dev", sub) - countIn("test", sub))).toBeLessThanOrEqual(1);
  });

  it("case 7: the same labels and seed give the same split", () => {
    expect(splitPhotos(labels, items, { seed: 7, tries: 50 })).toEqual(splitPhotos(labels, items, { seed: 7, tries: 50 }));
  });

  it("a photo labeled after the split, with no set, counts as test", () => {
    expect([setOf({ items: [], split: "dev" }), setOf({ items: [] })]).toEqual(["dev", "test"]);
  });
});

describe("splitLabelsFile", () => {
  const items = [{ id: 1, category: "lower_body", subcategory: "jeans", tags: { colors: ["black"] } }];
  function tmpLabels(labels: Record<string, OutfitLabel>): string {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "outfit-split-")), "outfit_labels.json");
    fs.writeFileSync(file, JSON.stringify(labels, null, 2));
    return file;
  }

  it("writes each photo's set into the labels file, keeping the rest of each label", () => {
    const file = tmpLabels({
      "a.jpg": { items: [{ id: 1 }], source: "outfit 1" },
      "b.jpg": { items: [{ id: 1 }], source: "page" },
    });
    splitLabelsFile(file, items, 1);
    const read = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, OutfitLabel>; // a fresh read
    expect(read["a.jpg"]).toEqual({ items: [{ id: 1 }], source: "outfit 1", split: "dev" });
    expect(read["b.jpg"].split).toBe("test");
  });

  it("case 8: refuses when a photo already has a set, and leaves the file unchanged", () => {
    const file = tmpLabels({ "a.jpg": { items: [{ id: 1 }], split: "dev" }, "b.jpg": { items: [{ id: 1 }] } });
    const before = fs.readFileSync(file, "utf8");
    expect(() => splitLabelsFile(file, items, 1)).toThrow("already split");
    expect(fs.readFileSync(file, "utf8")).toBe(before);
  });
});
