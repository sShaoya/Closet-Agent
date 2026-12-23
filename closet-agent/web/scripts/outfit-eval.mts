// The outfit eval: runs the app's outfit detection on the labeled outfit photos of one set and prints the report.
// Claude calls: 1 per photo (step 1) + 1 per worn piece (step 3), about 75 for dev. Saves nothing to the app's data:
// it reads the wardrobe snapshot (pipeline/outfit_eval_snapshot.py), has no cloud keys, and writes only the run file
// pipeline/eval_runs/outfit/<date>-<model>-<set>.json (ids and file names, no photos).
// Run from web/:
//   npm run eval:outfit -- --set dev [--model claude-opus-5-6]   # calls Claude
//   npm run eval:outfit -- --score <run file>                    # scores a saved run again: 0 calls
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs, parseEnv } from "node:util";
import { type OutfitLabel, type SavedRun, scoreSavedRun, setOf } from "@/lib/outfitEval";
import type { Item } from "@/lib/types";

const CLOSET_AGENT = path.resolve(import.meta.dirname, "..", "..");
const EVAL_DIR = path.join(CLOSET_AGENT, "database", "outfit_eval");
const SNAPSHOT = path.join(EVAL_DIR, "wardrobe-snapshot");
const RUNS_DIR = path.join(CLOSET_AGENT, "pipeline", "eval_runs", "outfit");

const { values } = parseArgs({
  options: {
    model: { type: "string", default: "claude-haiku-5-5" },
    set: { type: "string", default: "dev" },
    score: { type: "string" },
  },
});
const labels = JSON.parse(fs.readFileSync(path.join(EVAL_DIR, "outfit_labels.json"), "utf8")) as Record<string, OutfitLabel>;
// items.json = the items with their full tags (pipeline/outfit_eval_snapshot.py); no checksum: photos never change here
const items = JSON.parse(fs.readFileSync(path.join(SNAPSHOT, "items.json"), "utf8")) as Omit<Item, "checksum">[];

if (values.score) {
  const run = JSON.parse(fs.readFileSync(values.score, "utf8")) as SavedRun;
  console.log(scoreSavedRun(run, labels, items).join("\n"));
} else {
  await runSet(values.model!, values.set!);
}

async function runSet(model: string, set: string): Promise<void> {
  if (set !== "dev" && set !== "test") throw new Error("--set must be dev or test");
  if (!Object.values(labels).some((l) => l.split)) throw new Error("Not split yet: run scripts/outfit-eval-split.mts first");
  const photos = Object.keys(labels)
    .filter((p) => setOf(labels[p]) === set)
    .sort();

  // Before the app's code is loaded (it reads these once): the model, the snapshot as the data folder, a throwaway
  // photo cache, and no cloud: the eval can't reach the cloud database or storage.
  process.env.OOTD_MODEL = model;
  process.env.CLOSET_DATA_DIR = SNAPSHOT;
  process.env.CLOSET_CACHE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "outfit-eval-cache-"));
  for (const name of ["CLOSET_CLOUD", "DATABASE_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) delete process.env[name];
  process.env.ANTHROPIC_API_KEY ??= parseEnv(fs.readFileSync(path.join(CLOSET_AGENT, ".env"), "utf8")).ANTHROPIC_API_KEY;

  const { analyzeOutfit, matchItem } = await import("@/lib/llm/outfit");
  const { tokensUsed } = await import("@/lib/llm/client");
  const { normaliseOutfitPhoto } = await import("@/lib/photos");
  const { runPhoto } = await import("@/lib/outfitEval");
  const { taxonomy } = await import("@/lib/vocab");
  const { wardrobeTypes } = await import("@/lib/wardrobe");

  const wardrobe: Item[] = items.map((i) => ({ ...i, checksum: null }));
  const types = wardrobeTypes(await taxonomy());
  const steps = { analyzeOutfit, matchItem, tokens: () => ({ ...tokensUsed }) };
  const date = new Date().toLocaleDateString("en-CA"); // local date, YYYY-MM-DD (toISOString would give UTC)
  fs.mkdirSync(RUNS_DIR, { recursive: true });
  let file = path.join(RUNS_DIR, `${date}-${model}-${set}.json`);
  for (let n = 2; fs.existsSync(file); n++) file = path.join(RUNS_DIR, `${date}-${model}-${set}-${n}.json`);

  console.log(`${photos.length} ${set} photos with ${model}; saving to ${path.relative(CLOSET_AGENT, file)}`);
  const run: SavedRun = { model, set, answers: [] };
  for (const [k, name] of photos.entries()) {
    const photo = await normaliseOutfitPhoto(fs.readFileSync(path.join(EVAL_DIR, name)));
    const answer = await runPhoto(photo, name, wardrobe, types, steps);
    run.answers.push(answer);
    fs.writeFileSync(file, JSON.stringify(run, null, 2) + "\n"); // after every photo: a crash keeps what was done
    console.log(
      `${k + 1}/${photos.length} ${name}: ${answer.error ? `failed (${answer.error})` : `${answer.pieces.length} pieces`}`,
    );
  }
  console.log("\n" + scoreSavedRun(run, labels, items).join("\n"));
}
