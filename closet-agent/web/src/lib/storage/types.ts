// Where photo files live: the local data folder, or Supabase Storage in the cloud. Same keys in both.

export type FileStore = {
  /** The file's bytes, or undefined if there is no such file. */
  get(key: string): Promise<Buffer | undefined>;
  put(key: string, bytes: Buffer, contentType: string): Promise<void>;
  /** Delete the file; no error if it is already gone. */
  remove(key: string): Promise<void>;
  /** Keys of the files directly under `prefix` (e.g. "outfits/drafts/"), sorted. */
  list(prefix: string): Promise<string[]>;
  /** A number that grows when the file changes (cache freshness), or undefined if there is no such file. */
  version(key: string): Promise<number | undefined>;
};

/** A key must be a relative path that stays inside the store: no "..", no leading "/", not empty. */
export function checkKey(key: string): string {
  const parts = key.split("/");
  if (!key || key.startsWith("/") || key.includes("\\") || parts.some((p) => p === ".." || p === "." || p === "")) {
    throw new Error(`bad file key: ${JSON.stringify(key)}`);
  }
  return key;
}
