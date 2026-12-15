// File store on the local disk, under DATA_DIR (dev, tests, e2e, verify). Keys are paths relative to DATA_DIR,
// e.g. "wardrobe/shoes/x.png", "outfits/2026-12-01-abc.jpg".
import fs from "node:fs";
import path from "node:path";
import type { FileStore } from "@/lib/storage/types";
import { checkKey } from "@/lib/storage/types";

export function localStore(root: string): FileStore {
  const file = (key: string) => path.join(root, checkKey(key));
  return {
    async get(key) {
      try {
        return fs.readFileSync(file(key));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
        throw e;
      }
    },
    async put(key, bytes) {
      const f = file(key);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, bytes);
    },
    async remove(key) {
      fs.rmSync(file(key), { force: true });
    },
    async list(prefix) {
      const dir = path.dirname(file(`${prefix}x`)); // the folder the prefix names ("outfits/drafts/" -> outfits/drafts)
      if (!fs.existsSync(dir)) return [];
      const keyDir = path.relative(root, dir).split(path.sep).join("/");
      return fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isFile())
        .map((d) => `${keyDir}/${d.name}`)
        .filter((k) => k.startsWith(prefix))
        .sort();
    },
    async version(key) {
      try {
        return fs.statSync(file(key)).mtimeMs;
      } catch {
        return undefined;
      }
    },
  };
}
