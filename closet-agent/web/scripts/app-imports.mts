// Lets a plain Node script import the app's own code (src/lib) the way the app does, so the eval scripts run the
// exact functions the phone runs. Node already reads TypeScript; this adds the two things Next.js does for the app:
//   "@/lib/x"          -> src/lib/x.ts (the tsconfig "paths" alias, with the file extension filled in)
//   import data from "x.json" -> the file's JSON as the default export
// Use:  node --import ./scripts/app-imports.mts scripts/<script>.mts
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = path.resolve(import.meta.dirname, "..", "src");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (!specifier.startsWith("@/")) return nextResolve(specifier, context);
    const base = path.join(SRC, specifier.slice(2));
    const file = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")].find((f) =>
      fs.statSync(f, { throwIfNoEntry: false })?.isFile(),
    );
    if (!file) throw new Error(`Cannot find ${specifier} under ${SRC}`);
    return nextResolve(pathToFileURL(file).href, context);
  },
  load(url, context, nextLoad) {
    if (url.includes("/node_modules/")) return nextLoad(url, context);
    if (/\.tsx?$/.test(url)) return nextLoad(url, { ...context, format: "module-typescript" }); // the app's code is ESM
    if (!url.endsWith(".json")) return nextLoad(url, context);
    const json = fs.readFileSync(fileURLToPath(url), "utf8");
    return { format: "module", source: `export default ${json};`, shortCircuit: true };
  },
});
