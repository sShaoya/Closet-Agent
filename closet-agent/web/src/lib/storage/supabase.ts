// File store in Supabase Storage (the cloud): one private bucket, "closet", reached with the secret key
// (sb_secret_…) from the server only. Plain REST calls (https://supabase.com/docs/reference/api storage endpoints).
import type { FileStore } from "@/lib/storage/types";
import { checkKey } from "@/lib/storage/types";

const BUCKET = "closet";

export function supabaseStore(o: { url: string; secretKey: string; fetchFn?: typeof fetch }): FileStore {
  const fetchFn = o.fetchFn ?? fetch;
  const base = `${o.url.replace(/\/$/, "")}/storage/v1`;
  const auth = { apikey: o.secretKey }; // only here, as Supabase asks: the key isn't a JWT, so not Authorization: Bearer
  const objectUrl = (key: string) => `${base}/object/${BUCKET}/${checkKey(key).split("/").map(encodeURIComponent).join("/")}`;

  /** Supabase answers a missing object with 404, or with 400 and statusCode "404" in the body. */
  const isMissing = async (res: Response) =>
    res.status === 404 ||
    (res.status === 400 &&
      (
        (await res
          .clone()
          .json()
          .catch(() => ({}))) as { statusCode?: string }
      ).statusCode === "404");
  const fail = async (what: string, key: string, res: Response) =>
    new Error(`storage ${what} ${key}: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);

  return {
    async get(key) {
      const res = await fetchFn(objectUrl(key), { headers: auth });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      if (await isMissing(res)) return undefined;
      throw await fail("get", key, res);
    },
    async put(key, bytes, contentType) {
      const res = await fetchFn(objectUrl(key), {
        method: "POST",
        headers: { ...auth, "Content-Type": contentType, "x-upsert": "true" },
        body: new Uint8Array(bytes),
      });
      if (!res.ok) throw await fail("put", key, res);
    },
    async remove(key) {
      const res = await fetchFn(objectUrl(key), { method: "DELETE", headers: auth });
      if (!res.ok && !(await isMissing(res))) throw await fail("remove", key, res);
    },
    async list(prefix) {
      const folder = prefix.replace(/\/$/, "");
      const res = await fetchFn(`${base}/object/list/${BUCKET}`, {
        method: "POST",
        headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ prefix: folder, limit: 1000, offset: 0 }),
      });
      if (!res.ok) throw await fail("list", prefix, res);
      const entries = (await res.json()) as { name: string; id: string | null }[];
      return entries
        .filter((e) => e.id !== null) // folders have no id
        .map((e) => `${folder}/${e.name}`)
        .sort();
    },
    // No version here: the import replaces an item photo under the same key, so the resize cache is named after the
    // checksum stored with the item instead (lib/photos.ts resizedPhoto). Outfit photos are never rewritten.
    async version() {
      return 0;
    },
  };
}
