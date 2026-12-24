// The Supabase Storage backend (lib/storage/supabase.ts) with a fake fetch: never talks to the real cloud.
import { describe, expect, it, vi } from "vitest";
import { supabaseStore } from "@/lib/storage/supabase";

const URL_ = "https://proj.supabase.co";
const KEY = "sb_secret_test";

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };
function fakeFetch(reply: (c: Call) => Response) {
  const calls: Call[] = [];
  const fn = async (input: string | URL | Request, init: RequestInit = {}) => {
    const c: Call = {
      url: String(input),
      method: init.method ?? "GET",
      headers: Object.fromEntries(new Headers(init.headers).entries()),
      body: init.body,
    };
    calls.push(c);
    return reply(c);
  };
  return { calls, fetch: fn as typeof fetch };
}
const store = (f: typeof fetch) => supabaseStore({ url: URL_, secretKey: KEY, fetchFn: f });

describe("supabaseStore", () => {
  it("put uploads to the closet bucket with the secret key and content type", async () => {
    const f = fakeFetch(() => Response.json({ Key: "closet/outfits/a.jpg" }));
    await store(f.fetch).put("outfits/a.jpg", Buffer.from("jpeg"), "image/jpeg");
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0]).toMatchObject({
      url: `${URL_}/storage/v1/object/closet/outfits/a.jpg`,
      method: "POST",
      headers: { apikey: KEY, "content-type": "image/jpeg", "x-upsert": "true" },
    });
  });

  it("sends the key only as apikey, never as Authorization: Bearer (sb_secret_ keys aren't JWTs)", async () => {
    const f = fakeFetch(() => Response.json([]));
    const s = store(f.fetch);
    await s.get("outfits/a.jpg");
    await s.put("outfits/a.jpg", Buffer.from("x"), "image/jpeg");
    await s.remove("outfits/a.jpg");
    await s.list("outfits/");
    expect(f.calls).toHaveLength(4);
    for (const c of f.calls) {
      expect(c.headers.apikey).toBe(KEY);
      expect(c.headers).not.toHaveProperty("authorization");
    }
  });

  it("put throws when the upload fails, so nothing is recorded for a missing file", async () => {
    const f = fakeFetch(() => new Response("boom", { status: 500 }));
    await expect(store(f.fetch).put("outfits/a.jpg", Buffer.from("x"), "image/jpeg")).rejects.toThrow(/500/);
  });

  it("get returns the bytes, and undefined for a missing file (404, or Supabase's 400 not_found)", async () => {
    const ok = fakeFetch(() => new Response("bytes"));
    expect(await store(ok.fetch).get("wardrobe/shoes/x.png")).toEqual(Buffer.from("bytes"));
    expect(ok.calls[0]).toMatchObject({ url: `${URL_}/storage/v1/object/closet/wardrobe/shoes/x.png`, method: "GET" });

    const missing404 = fakeFetch(() => new Response("", { status: 404 }));
    expect(await store(missing404.fetch).get("outfits/none.jpg")).toBeUndefined();
    const missing400 = fakeFetch(() => Response.json({ statusCode: "404", error: "not_found" }, { status: 400 }));
    expect(await store(missing400.fetch).get("outfits/none.jpg")).toBeUndefined();
  });

  it("get throws on other errors", async () => {
    const f = fakeFetch(() => new Response("down", { status: 500 }));
    await expect(store(f.fetch).get("outfits/a.jpg")).rejects.toThrow(/500/);
  });

  it("encodes each part of the key, and rejects keys that leave the bucket", async () => {
    const f = fakeFetch(() => new Response("x"));
    await store(f.fetch).get("outfits/a b#.jpg");
    expect(f.calls[0].url).toBe(`${URL_}/storage/v1/object/closet/outfits/a%20b%23.jpg`);
    await expect(store(f.fetch).get("../x")).rejects.toThrow(/bad file key/);
  });

  it("remove deletes the object and doesn't mind if it's already gone", async () => {
    const f = fakeFetch(() => new Response("", { status: 404 }));
    await store(f.fetch).remove("outfits/drafts/a.jpg");
    expect(f.calls[0]).toMatchObject({ url: `${URL_}/storage/v1/object/closet/outfits/drafts/a.jpg`, method: "DELETE" });
  });

  it("list returns the keys of files under a prefix, sorted, without folders", async () => {
    const f = fakeFetch(() =>
      Response.json([
        { name: "b.json", id: "2" },
        { name: "a.jpg", id: "1" },
        { name: "sub", id: null },
      ]),
    );
    expect(await store(f.fetch).list("outfits/drafts/")).toEqual(["outfits/drafts/a.jpg", "outfits/drafts/b.json"]);
    expect(f.calls[0]).toMatchObject({ url: `${URL_}/storage/v1/object/list/closet`, method: "POST" });
    expect(JSON.parse(String(f.calls[0].body))).toMatchObject({ prefix: "outfits/drafts" });
  });

  it("version is 0 without a request: objects never change under the same key", async () => {
    const f = fakeFetch(() => new Response("x"));
    expect(await store(f.fetch).version("wardrobe/shoes/x.png")).toBe(0);
    expect(f.calls).toHaveLength(0);
  });
});

describe("fileStore", () => {
  it("uses Supabase only when CLOSET_CLOUD=1, the local folder otherwise (even with Supabase keys set)", async () => {
    vi.stubEnv("SUPABASE_URL", URL_);
    vi.stubEnv("SUPABASE_SECRET_KEY", KEY);
    const f = fakeFetch(() => new Response("cloud bytes"));
    vi.stubGlobal("fetch", f.fetch);
    try {
      const { fileStore } = await import("@/lib/storage");
      vi.stubEnv("CLOSET_CLOUD", "");
      await expect(fileStore().get("outfits/none.jpg")).resolves.toBeUndefined(); // local: no such file
      expect(f.calls).toHaveLength(0);
      vi.stubEnv("CLOSET_CLOUD", "1");
      expect(await fileStore().get("outfits/a.jpg")).toEqual(Buffer.from("cloud bytes"));
      expect(f.calls[0].url).toBe(`${URL_}/storage/v1/object/closet/outfits/a.jpg`);
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });
});
