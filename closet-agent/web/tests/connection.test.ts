// The query layer (lib/db/connection.ts) on PGlite, in a temporary data folder: never the real database/.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "closet-conn-"));
process.env.CLOSET_DATA_DIR = dir; // read when lib/paths loads, so import after this line
delete process.env.DATABASE_URL;
const { closeDb, query, transaction } = await import("@/lib/db/connection");

const insertItem = (imagePath: string) =>
  query<{ id: number }>(
    "INSERT INTO items (image_path, folder_category, folder_subcategory, category, subcategory, tags) VALUES ($1, 's', 's', 's', 's', '{}') RETURNING id",
    [imagePath],
  );

afterAll(closeDb);

describe("query", () => {
  it("creates the schema on first use and returns inserted ids as numbers", async () => {
    const [row] = await insertItem("wardrobe/a.png");
    expect(typeof row.id).toBe("number");
    expect(fs.existsSync(path.join(dir, "pglite"))).toBe(true);
  });

  it("returns COUNT as a number when cast to int", async () => {
    await insertItem("wardrobe/b.png");
    expect(await query("SELECT COUNT(*)::int AS n FROM items")).toEqual([{ n: 2 }]);
  });
});

describe("transaction", () => {
  it("rolls back everything when the function throws", async () => {
    await expect(
      transaction(async (tx) => {
        await tx.query("INSERT INTO outfits (photo_path, worn_on) VALUES ('p.jpg', '2026-12-01')");
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await query("SELECT COUNT(*)::int AS n FROM outfits")).toEqual([{ n: 0 }]);
  });

  it("commits when the function succeeds and returns its result", async () => {
    const id = await transaction(async (tx) => {
      const [o] = await tx.query<{ id: number }>(
        "INSERT INTO outfits (photo_path, worn_on) VALUES ('p.jpg', '2026-12-01') RETURNING id",
      );
      return o.id;
    });
    expect(await query("SELECT id FROM outfits")).toEqual([{ id }]);
  });
});

describe("which database", () => {
  it("stays on the local PGlite when DATABASE_URL is set but the cloud flag is off", async () => {
    process.env.DATABASE_URL = "postgres://cloud.invalid:5432/never";
    try {
      expect(await query("SELECT COUNT(*)::int AS n FROM items")).toEqual([{ n: 2 }]);
    } finally {
      delete process.env.DATABASE_URL;
    }
  });
});
