// One-time: split the labeled outfit photos into dev (for tuning) and test (for the honest score), by writing
// `split` into database/outfit_eval/outfit_labels.json. The 7 photos saved in the app go to dev; the rest are
// balanced by subcategory (lib/outfitEval.ts splitPhotos). Refuses if the file is already split. 0 Claude calls.
// Needs the wardrobe snapshot first (pipeline/outfit_eval_snapshot.py).
// Run from web/:  node --import ./scripts/app-imports.mts scripts/outfit-eval-split.mts
import fs from "node:fs";
import path from "node:path";
import { type SnapshotItem, splitLabelsFile } from "@/lib/outfitEval";

const EVAL_DIR = path.resolve(import.meta.dirname, "..", "..", "database", "outfit_eval");
const SEED = 20261220;

const items = JSON.parse(fs.readFileSync(path.join(EVAL_DIR, "wardrobe-snapshot", "items.json"), "utf8")) as SnapshotItem[];
const split = splitLabelsFile(path.join(EVAL_DIR, "outfit_labels.json"), items, SEED);
const dev = Object.values(split).filter((s) => s === "dev").length;
console.log(`${Object.keys(split).length} photos: ${dev} dev, ${Object.keys(split).length - dev} test`);
