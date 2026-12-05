// Database + file storage, against a temporary data folder (CLOSET_DATA_DIR), never the real database/.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { insertItem, makeDataDir, tagsFor } from "./helpers/tempData";

const dir = makeDataDir(["shoes", "upper_body/coat"]);
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
const { getItem, listItems } = await import("@/lib/db/items");
const { getOutfit, insertOutfit, listOutfitsBetween } = await import("@/lib/db/outfits");
const { daysLogged, wearStats } = await import("@/lib/db/stats");
const { deleteDraft, loadDraft, photoFile, saveDraft, writeOutfitFiles } = await import("@/lib/storage");
const { finalizeOotd } = await import("@/lib/ootd");

const shoes = insertItem(dir, { category: "shoes", subcategory: "shoes", tags: { item_type: "white sneakers" } });
const coat = insertItem(dir, { category: "upper_body", subcategory: "coat" });

describe("items", () => {
  it("lists items in id order with parsed tags", () => {
    const items = listItems();
    expect(items.map((i) => i.id)).toEqual([shoes, coat]);
    expect(items[0].tags.item_type).toBe("white sneakers");
  });
  it("gets one item, or undefined", () => {
    expect(getItem(coat)?.category).toBe("upper_body");
    expect(getItem(9999)).toBeUndefined();
  });
});

describe("outfits and wear stats", () => {
  it("saves outfits with their items and counts distinct days worn", () => {
    const a = insertOutfit({
      photoPath: "outfits/a.jpg",
      collagePath: "outfits/a-collage.jpg",
      wornOn: "2026-11-02",
      tags: { n: 1 },
      itemIds: [shoes, coat],
    });
    insertOutfit({ photoPath: "outfits/b.jpg", collagePath: null, wornOn: "2026-11-10", tags: null, itemIds: [shoes] });
    insertOutfit({ photoPath: "outfits/c.jpg", collagePath: null, wornOn: "2026-11-10", tags: null, itemIds: [shoes, shoes] }); // same day again

    expect(getOutfit(a)).toEqual({
      id: a,
      photoPath: "outfits/a.jpg",
      collagePath: "outfits/a-collage.jpg",
      wornOn: "2026-11-02",
      tags: { n: 1 },
    });
    expect(getOutfit(9999)).toBeUndefined();

    const all = wearStats();
    expect(all.get(shoes)).toEqual({ count: 2, lastWorn: "2026-11-10" });
    expect(all.get(coat)).toEqual({ count: 1, lastWorn: "2026-11-02" });
    expect(wearStats("2026-11-05").get(coat)).toBeUndefined();
    expect(daysLogged("2026-11-01")).toBe(2);
    expect(daysLogged("2026-11-05")).toBe(1);

    const month = listOutfitsBetween("2026-11-01", "2026-11-30");
    expect(month.map((o) => [o.wornOn, o.itemIds])).toEqual([
      ["2026-11-02", [shoes, coat]],
      ["2026-11-10", [shoes]],
      ["2026-11-10", [shoes]], // the same item twice is stored once
    ]);
    expect(month[0].tags).toEqual({ n: 1 });
    expect(listOutfitsBetween("2026-11-03", "2026-11-09")).toEqual([]);
    expect(listOutfitsBetween("2026-11-10", "2026-11-10")).toHaveLength(2); // both ends included
  });

  it("rolls back an outfit whose items don't exist", () => {
    const before = daysLogged("2000-01-01");
    expect(() =>
      insertOutfit({ photoPath: "x.jpg", collagePath: null, wornOn: "2026-12-01", tags: null, itemIds: [9999] }),
    ).toThrow();
    expect(daysLogged("2000-01-01")).toBe(before);
  });
});

describe("storage", () => {
  it("saves, loads and deletes drafts", () => {
    const id = saveDraft(Buffer.from("jpeg"), { a: 1 });
    expect(loadDraft(id)).toEqual({ photo: Buffer.from("jpeg"), meta: { a: 1 } });
    deleteDraft(id);
    expect(loadDraft(id)).toBeUndefined();
  });
  it("never lets a draft id reach outside the drafts folder", () => {
    expect(loadDraft("../../closet")).toBeUndefined();
    expect(() => deleteDraft("../../closet")).not.toThrow();
    expect(fs.existsSync(path.join(dir, "closet.db"))).toBe(true);
  });
  it("writes outfit files under outfits/", () => {
    const files = writeOutfitFiles({ photo: Buffer.from("p"), collage: Buffer.from("c"), wornOn: "2026-11-16" });
    expect(files.photoPath).toMatch(/^outfits\/2026-11-16-.+\.jpg$/);
    expect(fs.readFileSync(path.join(dir, files.collagePath!), "utf8")).toBe("c");
    expect(writeOutfitFiles({ photo: Buffer.from("p"), collage: null, wornOn: "2026-11-16" }).collagePath).toBeNull();
  });
  it("resolves item photos inside the data folder", () => {
    expect(photoFile(getItem(shoes)!)).toBe(path.join(dir, getItem(shoes)!.imagePath));
  });
});

describe("finalizeOotd", () => {
  it("rejects an expired draft and an empty selection without saving anything", async () => {
    expect(await finalizeOotd("no-such-draft", [shoes], "2026-11-16")).toEqual({
      isSaved: false,
      message: expect.stringMatching(/expired/),
    });
    const id = saveDraft(Buffer.from("jpeg"), {});
    expect(await finalizeOotd(id, [9999], "2026-11-16")).toEqual({
      isSaved: false,
      message: expect.stringMatching(/at least one/),
    });
  });
});

describe("wardrobe grouping", () => {
  it("groups an item by its tagged subcategory, not by the folder its photo is in", async () => {
    const { groupItems } = await import("@/lib/wardrobe");
    const db = new DatabaseSync(path.join(dir, "closet.db"));
    const vest = Number(
      db
        .prepare(
          "INSERT INTO items (image_path, folder_category, folder_subcategory, category, subcategory, tags) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(
          "wardrobe/upper_body/tops/vest.png",
          "upper_body",
          "tops",
          "upper_body",
          "blazer",
          JSON.stringify(tagsFor("upper_body", "blazer")),
        ).lastInsertRowid,
    );
    db.close();

    const upper = groupItems(listItems()).find((g) => g.category === "upper_body");
    const subs = Object.fromEntries(upper!.subcategories.map((s) => [s.subcategory, s.items.map((i) => i.id)]));
    expect(subs.blazer).toEqual([vest]);
    expect(subs.tops).toBeUndefined();
  });
});
