// Database + file storage, against a temporary data folder (CLOSET_DATA_DIR), never the real database/.
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it, vi } from "vitest";
import { insertItem, makeDataDir, tagsFor, testQuery } from "./helpers/tempData";

const dir = makeDataDir(["shoes", "upper_body/coat"]);
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
const { getItem, listItems } = await import("@/lib/db/items");
const { findOutfitByDraft, getOutfit, insertOutfit, isUniqueViolation, listOutfitsBetween } = await import("@/lib/db/outfits");
const { daysLogged, wearStats } = await import("@/lib/db/stats");
const { closeDb } = await import("@/lib/db/connection");
const { DRAFT_MAX_AGE_MS, deleteDraft, deleteOldDrafts, fileStore, loadDraft, saveDraft, writeOutfitFiles } =
  await import("@/lib/storage");
const { finalizeOotd } = await import("@/lib/ootd");

const shoes = await insertItem(dir, { category: "shoes", subcategory: "shoes", tags: { item_type: "white sneakers" } });
const coat = await insertItem(dir, { category: "upper_body", subcategory: "coat" });

describe("items", () => {
  it("lists items in id order with parsed tags", async () => {
    const items = await listItems();
    expect(items.map((i) => i.id)).toEqual([shoes, coat]);
    expect(items[0].tags.item_type).toBe("white sneakers");
  });
  it("carries the photo checksum, or null before the first upload with one", async () => {
    await testQuery("UPDATE items SET checksum = 'abc' WHERE id = $1", [coat]);
    expect((await getItem(coat))?.checksum).toBe("abc");
    expect((await getItem(shoes))?.checksum).toBeNull();
  });
  it("gets one item, or undefined", async () => {
    expect((await getItem(coat))?.category).toBe("upper_body");
    expect(await getItem(9999)).toBeUndefined();
  });
});

describe("outfits and wear stats", () => {
  it("saves outfits with their items and counts distinct days worn", async () => {
    const a = await insertOutfit({
      photoPath: "outfits/a.jpg",
      collagePath: "outfits/a-collage.jpg",
      wornOn: "2026-11-02",
      tags: { n: 1 },
      itemIds: [shoes, coat],
    });
    await insertOutfit({ photoPath: "outfits/b.jpg", collagePath: null, wornOn: "2026-11-10", tags: null, itemIds: [shoes] });
    await insertOutfit({
      photoPath: "outfits/c.jpg",
      collagePath: null,
      wornOn: "2026-11-10",
      tags: null,
      itemIds: [shoes, shoes],
    }); // same day again

    expect(await getOutfit(a)).toEqual({
      id: a,
      photoPath: "outfits/a.jpg",
      collagePath: "outfits/a-collage.jpg",
      wornOn: "2026-11-02",
      tags: { n: 1 },
    });
    expect(await getOutfit(9999)).toBeUndefined();

    const all = await wearStats();
    expect(all.get(shoes)).toEqual({ count: 2, lastWorn: "2026-11-10" });
    expect(all.get(coat)).toEqual({ count: 1, lastWorn: "2026-11-02" });
    expect((await wearStats("2026-11-05")).get(coat)).toBeUndefined();
    expect(await daysLogged("2026-11-01")).toBe(2);
    expect(await daysLogged("2026-11-05")).toBe(1);

    const month = await listOutfitsBetween("2026-11-01", "2026-11-30");
    expect(month.map((o) => [o.wornOn, o.itemIds])).toEqual([
      ["2026-11-02", [shoes, coat]],
      ["2026-11-10", [shoes]],
      ["2026-11-10", [shoes]], // the same item twice is stored once
    ]);
    expect(month[0].tags).toEqual({ n: 1 });
    expect(await listOutfitsBetween("2026-11-03", "2026-11-09")).toEqual([]);
    expect(await listOutfitsBetween("2026-11-10", "2026-11-10")).toHaveLength(2); // both ends included
  });

  it("a saved outfit is still there after the database is closed and opened again (read back through a new connection)", async () => {
    const id = await insertOutfit({
      photoPath: "outfits/r.jpg",
      collagePath: null,
      wornOn: "2026-12-02",
      tags: null,
      itemIds: [shoes],
    });
    await closeDb(); // like a restart: anything not committed is gone
    expect(await getOutfit(id)).toMatchObject({ id, wornOn: "2026-12-02" });
    expect((await listOutfitsBetween("2026-12-02", "2026-12-02"))[0].itemIds).toEqual([shoes]);
  });

  it("rolls back an outfit whose items don't exist", async () => {
    const before = await daysLogged("2000-01-01");
    await expect(
      insertOutfit({ photoPath: "x.jpg", collagePath: null, wornOn: "2026-12-01", tags: null, itemIds: [9999] }),
    ).rejects.toThrow();
    expect(await daysLogged("2000-01-01")).toBe(before);
  });
});

describe("outfits.draft_id", () => {
  const outfit = (draftId: string | null, itemIds = [shoes]) => ({
    photoPath: "outfits/d.jpg",
    collagePath: null,
    wornOn: "2026-12-03",
    tags: null,
    itemIds,
    draftId,
  });

  it("allows one outfit per draft, and any number without one", async () => {
    await insertOutfit(outfit(null));
    await insertOutfit(outfit(null));
    await insertOutfit(outfit("uniq0001-aa"));
    const err = await insertOutfit(outfit("uniq0001-aa")).catch((e: unknown) => e);
    expect(isUniqueViolation(err)).toBe(true);
    expect(isUniqueViolation(new Error("other"))).toBe(false);
    await closeDb(); // read back through a new connection
    const [{ n }] = await testQuery<{ n: number }>("SELECT count(*)::int AS n FROM outfits WHERE draft_id = $1", ["uniq0001-aa"]);
    expect(n).toBe(1);
  });

  it("finds the outfit saved from a draft, with its item ids sorted", async () => {
    const id = await insertOutfit(
      outfit(
        "find0001-aa",
        [coat, shoes].sort((a, b) => b - a),
      ),
    );
    expect(await findOutfitByDraft("find0001-aa")).toEqual({
      id,
      wornOn: "2026-12-03",
      itemIds: [shoes, coat].sort((a, b) => a - b),
    });
    expect(await findOutfitByDraft("none0001-aa")).toBeUndefined();
  });

  it("adds draft_id to a database that already has outfits, and running the schema again is safe", async () => {
    const schema = fs.readFileSync(path.join(process.cwd(), "..", "pipeline", "schema.sql"), "utf8");
    const oldSchema = schema
      .split("\n")
      .filter((l) => !l.includes("draft_id"))
      .join("\n");
    expect(oldSchema).not.toEqual(schema); // the schema has the new line
    const db = new PGlite();
    await db.exec(oldSchema);
    await db.query("INSERT INTO outfits (photo_path, worn_on) VALUES ('outfits/old.jpg', '2026-01-01')");
    await db.exec(schema);
    await db.exec(schema);
    expect((await db.query("SELECT photo_path, draft_id FROM outfits")).rows).toEqual([
      { photo_path: "outfits/old.jpg", draft_id: null },
    ]);
    await db.query("INSERT INTO outfits (photo_path, worn_on, draft_id) VALUES ('outfits/new.jpg', '2026-12-01', 'x')");
    await db.close();
  });
});

describe("storage", () => {
  it("saves, loads and deletes drafts", async () => {
    const id = await saveDraft(Buffer.from("jpeg"), { a: 1 });
    expect(await loadDraft(id)).toEqual({ photo: Buffer.from("jpeg"), meta: { a: 1 } });
    await deleteDraft(id);
    expect(await loadDraft(id)).toBeUndefined();
  });
  it("never lets a draft id reach outside the drafts folder", async () => {
    fs.writeFileSync(path.join(dir, "closet.jpg"), "keep");
    expect(await loadDraft("../../closet")).toBeUndefined();
    await expect(deleteDraft("../../closet")).resolves.toBeUndefined();
    expect(fs.existsSync(path.join(dir, "closet.jpg"))).toBe(true);
  });
  it("writes outfit files under outfits/", async () => {
    const files = await writeOutfitFiles({ photo: Buffer.from("p"), collage: Buffer.from("c"), wornOn: "2026-11-16" });
    expect(files.photoPath).toMatch(/^outfits\/2026-11-16-.+\.jpg$/);
    expect(fs.readFileSync(path.join(dir, files.collagePath!), "utf8")).toBe("c");
    expect((await writeOutfitFiles({ photo: Buffer.from("p"), collage: null, wornOn: "2026-11-16" })).collagePath).toBeNull();
  });
});

describe("local file store", () => {
  it("puts, gets, lists and removes files by key", async () => {
    const store = fileStore();
    await store.put("outfits/x/a.jpg", Buffer.from("a"), "image/jpeg");
    expect(await store.get("outfits/x/a.jpg")).toEqual(Buffer.from("a"));
    expect(await store.list("outfits/x/")).toEqual(["outfits/x/a.jpg"]);
    expect(await store.version("outfits/x/a.jpg")).toBeGreaterThan(0);
    await store.remove("outfits/x/a.jpg");
    expect(await store.get("outfits/x/a.jpg")).toBeUndefined();
    expect(await store.version("outfits/x/a.jpg")).toBeUndefined();
    expect(await store.list("nothing-here/")).toEqual([]);
  });
  it("rejects a key that leaves the data folder", async () => {
    const store = fileStore();
    for (const bad of ["../closet.db", "outfits/../../x", "/etc/passwd", ""]) {
      await expect(store.get(bad)).rejects.toThrow(/bad file key/);
    }
  });
});

describe("draft expiry", () => {
  const T = 1_800_000_000_000; // ms
  it("loads a draft 1 ms under 24 hours old", async () => {
    const id = await saveDraft(Buffer.from("jpeg"), {}, T);
    expect(await loadDraft(id, T + DRAFT_MAX_AGE_MS - 1)).toBeDefined();
  });
  it("treats a draft 1 ms over 24 hours old as missing", async () => {
    const id = await saveDraft(Buffer.from("jpeg"), {}, T);
    expect(await loadDraft(id, T + DRAFT_MAX_AGE_MS + 1)).toBeUndefined();
  });
});

describe("deleteOldDrafts", () => {
  const hoursAgo = (h: number) => Date.now() - h * 60 * 60 * 1000;
  const draftFiles = (id: string) => [".jpg", ".json"].map((ext) => path.join(dir, "outfits", "drafts", id + ext));
  it("deletes drafts older than 24 hours and nothing else", async () => {
    const old = await saveDraft(Buffer.from("old"), {}, hoursAgo(25));
    const recent = await saveDraft(Buffer.from("recent"), {}, hoursAgo(1));
    const saved = await writeOutfitFiles({ photo: Buffer.from("p"), collage: Buffer.from("c"), wornOn: "2026-11-22" });
    const savedFiles = [saved.photoPath, saved.collagePath!].map((f) => path.join(dir, f));

    await deleteOldDrafts();

    expect(draftFiles(old).some((f) => fs.existsSync(f))).toBe(false);
    expect(await loadDraft(recent)).toBeDefined();
    expect(savedFiles.every((f) => fs.existsSync(f))).toBe(true);
  });
  it("never throws: no drafts folder, or a file it can't delete", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    fs.rmSync(path.join(dir, "outfits", "drafts"), { recursive: true, force: true });
    await expect(deleteOldDrafts()).resolves.toBeUndefined();

    const old = await saveDraft(Buffer.from("old"), {}, hoursAgo(25));
    const rm = vi.spyOn(fs, "rmSync").mockImplementation(() => {
      throw new Error("permission denied");
    });
    try {
      await expect(deleteOldDrafts()).resolves.toBeUndefined();
      expect(logged).toHaveBeenCalled();
    } finally {
      rm.mockRestore(); // restored even if an assertion fails, so later tests can delete files
      logged.mockRestore();
    }
    await deleteDraft(old); // leave no old draft behind for later tests
  });
});

describe("finalizeOotd", () => {
  it("rejects an expired draft and an empty selection without saving anything", async () => {
    expect(await finalizeOotd("no-such-draft", [shoes], "2026-11-16")).toEqual({
      isSaved: false,
      message: expect.stringMatching(/expired/),
    });
    const id = await saveDraft(Buffer.from("jpeg"), {});
    expect(await finalizeOotd(id, [9999], "2026-11-16")).toEqual({
      isSaved: false,
      message: expect.stringMatching(/at least one/),
    });
  });
});

describe("wardrobe grouping", () => {
  it("groups an item by its tagged subcategory, not by the folder its photo is in", async () => {
    const { groupItems } = await import("@/lib/wardrobe");
    const { taxonomy } = await import("@/lib/vocab");
    const [{ id: vest }] = await testQuery<{ id: number }>(
      "INSERT INTO items (image_path, folder_category, folder_subcategory, category, subcategory, tags) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [
        "wardrobe/upper_body/tops/vest.png",
        "upper_body",
        "tops",
        "upper_body",
        "blazer",
        JSON.stringify(tagsFor("upper_body", "blazer")),
      ],
    );

    const upper = groupItems(await listItems(), await taxonomy()).find((g) => g.category === "upper_body");
    const subs = Object.fromEntries(upper!.subcategories.map((s) => [s.subcategory, s.items.map((i) => i.id)]));
    expect(subs.blazer).toEqual([vest]);
    expect(subs.tops).toBeUndefined();
  });
});
