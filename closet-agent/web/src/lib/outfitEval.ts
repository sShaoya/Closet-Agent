// The outfit eval: how well outfit detection finds the worn items in the user's labeled outfit photos.
// Pure functions over saved answers (no Claude calls here): the run script (scripts/outfit-eval.mts) calls Claude and
// saves each photo's answer; scoring and the report can then be redone for free.
import fs from "node:fs";
import type { Analysis, WornPiece } from "@/lib/llm/outfit";
import { candidatesFor } from "@/lib/matching";
import type { Item } from "@/lib/types";

/** One worn piece as the app saw it: step 1's type and colours, step 2's look-alikes (in order), step 3's raw pick. */
export type Piece = {
  type: string; // "category/subcategory", or the category alone when it has no subcategories ("dress")
  colors: string[];
  lookalikes: number[];
  picked: number | null; // the id Claude chose, also when its confidence was low; null for "none"
  confidence?: string;
};

/** Everything saved for one photo of a run. `error` is set when a Claude call failed (then `pieces` is empty). */
export type PhotoAnswer = {
  photo: string;
  pieces: Piece[];
  tokens: { input: number; output: number };
  seconds: number;
  error?: string;
};

/** An item the user labeled as worn in the photo, with its wardrobe tags. */
export type WornItem = { id: number; category: string; subcategory: string; colors: string[] };

/** One worn item through the steps. `picked` = Claude's raw pick was this item; `found` = the app suggested it. */
export type ItemScore = {
  id: number;
  missed: boolean; // no piece of its category: step 1 didn't see it
  step1Sub: boolean; // its piece has the item's category/subcategory (false: seen, but the wrong subcategory)
  step1Color: boolean; // its piece's main colour is the item's main colour
  inList: boolean; // among its piece's look-alikes
  place: number | null; // 1-based place in the look-alikes
  picked: boolean;
  confidence: string | null; // of its piece's pick
  found: boolean;
};

export type PhotoScore = { photo: string; items: ItemScore[]; extraPicks: number[]; failed: boolean };

function typeOf(item: WornItem): string {
  return item.category === item.subcategory ? item.category : `${item.category}/${item.subcategory}`;
}

/** The items the app would suggest, by its rules: no item for a low-confidence pick, each item at most once. */
function suggestions(pieces: Piece[]): number[] {
  const seen = new Set<number>();
  for (const p of pieces) if (p.picked !== null && p.confidence !== "low") seen.add(p.picked);
  return [...seen];
}

/** Pairs each worn item with one piece, in tiers: the piece that picked it, else one whose look-alikes hold it, else
 * one of the same subcategory, else one of the same category (seen, but given the wrong subcategory: boots called
 * dress shoes). A piece pairs with one item only; an item left without a piece was not seen by step 1. Within a tier,
 * items are tried in label order, so with two look-alike pieces the first item gets the first piece. */
function pair(pieces: Piece[], worn: WornItem[]): Map<number, Piece> {
  const paired = new Map<number, Piece>();
  const used = new Set<Piece>();
  const tiers: ((p: Piece, w: WornItem) => boolean)[] = [
    (p, w) => p.picked === w.id,
    (p, w) => p.lookalikes.includes(w.id),
    (p, w) => p.type === typeOf(w),
    (p, w) => p.type.split("/")[0] === w.category,
  ];
  for (const fits of tiers) {
    for (const w of worn) {
      if (paired.has(w.id)) continue;
      const p = pieces.find((x) => !used.has(x) && fits(x, w));
      if (p) {
        paired.set(w.id, p);
        used.add(p);
      }
    }
  }
  return paired;
}

/** Scores one photo's answer against the items the user labeled as worn. */
export function scorePhoto(answer: PhotoAnswer, worn: WornItem[]): PhotoScore {
  const suggested = suggestions(answer.pieces);
  const paired = pair(answer.pieces, worn);
  const items = worn.map((w): ItemScore => {
    const p = paired.get(w.id);
    const index = p ? p.lookalikes.indexOf(w.id) : -1;
    return {
      id: w.id,
      missed: !p,
      step1Sub: !!p && p.type === typeOf(w),
      step1Color: !!p && p.colors[0] === w.colors[0],
      inList: index >= 0,
      place: index >= 0 ? index + 1 : null,
      picked: !!p && p.picked === w.id,
      confidence: p?.confidence ?? null,
      found: suggested.includes(w.id),
    };
  });
  const wornIds = new Set(worn.map((w) => w.id));
  return { photo: answer.photo, items, extraPicks: suggested.filter((id) => !wornIds.has(id)), failed: !!answer.error };
}

/** USD per million tokens (input, output), for the dollars-per-photo line. */
export const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-opus-5-5": { input: 4.0, output: 20.0 },
  "claude-opus-5-6": { input: 4.0, output: 20.0 },
  "claude-sonnet-5-5": { input: 2.0, output: 10.0 },
  "claude-sonnet-5-6": { input: 2.0, output: 10.0 },
};

/** A wardrobe item from the snapshot (only what scoring needs). */
export type SnapshotItem = { id: number; category: string; subcategory: string; tags: { colors: string[] } };

/** A labeled outfit photo: the items the user says are worn, and its set once split. */
export type OutfitLabel = { items: { id: number }[]; split?: "dev" | "test"; source?: string };

const CONFIDENCE_LEVELS = ["high", "medium", "low"];

function share(n: number, total: number): string {
  return `${n}/${total} (${total ? Math.round((100 * n) / total) : 0}%)`;
}

/** The worn items of a photo, with their wardrobe tags. Throws if a labeled item is not in the snapshot: scoring
 * without it would make the score look better than it is (take a new snapshot, or fix the label). */
export function wornItems(label: OutfitLabel, itemsById: Map<number, SnapshotItem>): WornItem[] {
  return label.items.map(({ id }) => {
    const item = itemsById.get(id);
    if (!item) throw new Error(`Labeled item ${id} is not in the wardrobe snapshot`);
    return { id, category: item.category, subcategory: item.subcategory, colors: item.tags.colors };
  });
}

function rightRate(picks: { level?: string; right: boolean }[], level: string): string | null {
  const at = picks.filter((p) => p.level === level);
  const right = at.filter((p) => p.right).length;
  return at.length ? `  ${level}: ${right}/${at.length} right (${Math.round((100 * right) / at.length)}%)` : null;
}

/** The report's lines for a run. Counts sit next to every percentage: with ~75 items, one item is 1–2 points.
 * Recall counts failed photos' items as not found; the per-step lines cover only the photos that got an answer. */
export function report(
  answers: PhotoAnswer[],
  labels: Record<string, OutfitLabel>,
  items: SnapshotItem[],
  opts: { model: string; devItemIds?: Set<number> },
): string[] {
  const itemsById = new Map(items.map((i) => [i.id, i]));
  const scores = answers.map((a) => {
    if (!labels[a.photo]) throw new Error(`${a.photo} has no label: was it renamed after the run?`);
    return scorePhoto(a, wornItems(labels[a.photo], itemsById));
  });
  const all = scores.flatMap((s) => s.items);
  const answered = scores.filter((s) => !s.failed).flatMap((s) => s.items);
  const count = (list: ItemScore[], test: (i: ItemScore) => boolean) => list.filter(test).length;
  const found = count(all, (i) => i.found);
  const extra = scores.reduce((n, s) => n + s.extraPicks.length, 0);
  const inList = answered.filter((i) => i.inList);
  const places = inList.map((i) => i.place ?? 0).sort((x, y) => x - y);

  const lines = [
    `Model: ${opts.model}`,
    `Photos: ${answers.length} (${scores.filter((s) => s.failed).length} failed)`,
    `Recall (worn items the app found): ${share(found, all.length)}`,
    `Precision (suggested items that were worn): ${share(found, found + extra)}`,
  ];
  if (opts.devItemIds) {
    const unseen = all.filter((i) => !opts.devItemIds?.has(i.id));
    lines.push(
      `Recall, items never seen in dev: ${share(
        count(unseen, (i) => i.found),
        unseen.length,
      )}`,
    );
  }
  lines.push(
    `Step 1, seen (a piece in its category): ${share(
      count(answered, (i) => !i.missed),
      answered.length,
    )}` +
      ` | subcategory right: ${share(
        count(answered, (i) => i.step1Sub),
        answered.length,
      )}` +
      ` | main colour right: ${share(
        count(answered, (i) => i.step1Color),
        answered.length,
      )}`,
    `Step 2, among the look-alikes: ${share(inList.length, answered.length)} | places: ${places.join(", ") || "-"}`,
    `Step 3, picked when among the look-alikes: ${share(
      count(inList, (i) => i.picked),
      inList.length,
    )}`,
    "Claude's picks by confidence (raw pick, before the app drops low ones):",
  );
  const picks = answers.flatMap((a, k) => {
    const wornIds = new Set(scores[k].items.map((i) => i.id));
    return a.pieces.flatMap((p) => (p.picked === null ? [] : [{ level: p.confidence, right: wornIds.has(p.picked) }]));
  });
  for (const level of CONFIDENCE_LEVELS) {
    const line = rightRate(picks, level);
    if (line) lines.push(line);
  }
  const n = answers.length || 1;
  const seconds = answers.reduce((s, a) => s + a.seconds, 0) / n;
  const price = PRICES[opts.model];
  const cost = (a: PhotoAnswer) => (price ? (a.tokens.input * price.input + a.tokens.output * price.output) / 1e6 : 0);
  const perPhoto = answers.reduce((s, a) => s + cost(a), 0) / n;
  // Under 10 cents, 4 decimals: a Haiku photo costs about $0.003, which 2 decimals would show as $0.00
  const dollars = price ? `$${perPhoto.toFixed(perPhoto < 0.1 ? 4 : 2)}` : `$? (no price for ${opts.model})`;
  lines.push(`Per photo: ${dollars}, ${seconds.toFixed(1)} s`);
  return lines;
}

/** A photo's set. A photo labeled after the split has none yet and counts as test: tuning never saw it. */
export function setOf(label: OutfitLabel): "dev" | "test" {
  return label.split ?? "test";
}

/** A small seeded random number generator (mulberry32): the same seed always gives the same numbers. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Splits the labeled photos into dev and test, about half each. The photos saved in the app (source "outfit N") go
 * to dev: earlier tuning saw them. The rest: `tries` seeded shuffles, keeping the one whose dev and test have the most
 * similar count of worn items per subcategory (with 31 photos a plain shuffle can put most bags in one half). */
export function splitPhotos(
  labels: Record<string, OutfitLabel>,
  itemsById: Map<number, SnapshotItem>,
  opts: { seed: number; tries: number },
): Record<string, "dev" | "test"> {
  const photos = Object.keys(labels).sort();
  const fromApp = photos.filter((p) => labels[p].source?.startsWith("outfit "));
  const rest = photos.filter((p) => !fromApp.includes(p));
  const devFromRest = Math.max(0, Math.floor(photos.length / 2) - fromApp.length);
  const subsOf = (p: string) => wornItems(labels[p], itemsById).map((w) => `${w.category}/${w.subcategory}`);
  const imbalance = (dev: string[]) => {
    const diff = new Map<string, number>();
    for (const p of photos) for (const s of subsOf(p)) diff.set(s, (diff.get(s) ?? 0) + (dev.includes(p) ? 1 : -1));
    return [...diff.values()].reduce((n, d) => n + Math.abs(d), 0);
  };
  const random = seededRandom(opts.seed);
  let best: string[] = [];
  let bestScore = Infinity;
  for (let t = 0; t < opts.tries; t++) {
    const order = [...rest];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const dev = [...fromApp, ...order.slice(0, devFromRest)];
    const score = imbalance(dev);
    if (score < bestScore) [best, bestScore] = [dev, score];
  }
  return Object.fromEntries(photos.map((p) => [p, best.includes(p) ? "dev" : "test"]));
}

/** Writes each photo's set into the labels file, once. Refuses if any photo already has a set: the split must never
 * change by itself. Writes a temp file and renames it, so the file is never left half written. */
export function splitLabelsFile(labelsFile: string, items: SnapshotItem[], seed: number): Record<string, "dev" | "test"> {
  const labels = JSON.parse(fs.readFileSync(labelsFile, "utf8")) as Record<string, OutfitLabel>;
  if (Object.values(labels).some((l) => l.split)) throw new Error(`${labelsFile} is already split; it never changes`);
  const split = splitPhotos(labels, new Map(items.map((i) => [i.id, i])), { seed, tries: 1000 });
  const out = Object.fromEntries(Object.entries(labels).map(([p, l]) => [p, { ...l, split: split[p] }]));
  fs.writeFileSync(`${labelsFile}.tmp`, JSON.stringify(out, null, 2) + "\n");
  fs.renameSync(`${labelsFile}.tmp`, labelsFile);
  return split;
}

/** The app's detection steps, passed in so tests can fake Claude. `tokens` = tokens used so far by all calls. */
export type RunSteps = {
  analyzeOutfit: (photo: Buffer, types: string[]) => Promise<Analysis>;
  matchItem: (photo: Buffer, worn: WornPiece, candidates: Item[]) => Promise<{ confidence?: string; picked: number | null }>;
  tokens: () => { input: number; output: number };
};

/** Runs one photo through the app's steps, as analyzeOotd does but saving nothing: step 1 (analyzeOutfit), step 2
 * (candidatesFor: the look-alikes), step 3 (matchItem per piece, in parallel). A failed call becomes the photo's
 * `error` instead of stopping the run. `photo` = the upright JPEG (normaliseOutfitPhoto). */
export async function runPhoto(
  photo: Buffer,
  name: string,
  items: Item[],
  types: string[],
  steps: RunSteps,
): Promise<PhotoAnswer> {
  const start = Date.now();
  const before = steps.tokens();
  let pieces: Piece[] = [];
  let error: string | undefined;
  try {
    const analysis = await steps.analyzeOutfit(photo, types);
    const worn = analysis.is_outfit_photo ? analysis.items : [];
    const lookalikes = worn.map((w) => candidatesFor(w, items));
    const matches = await Promise.all(worn.map((w, i) => steps.matchItem(photo, w, lookalikes[i])));
    pieces = worn.map((w, i) => ({
      type: w.type,
      colors: w.colors,
      lookalikes: lookalikes[i].map((c) => c.id),
      picked: matches[i].picked,
      ...(matches[i].confidence ? { confidence: matches[i].confidence } : {}),
    }));
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const after = steps.tokens();
  return {
    photo: name,
    pieces,
    tokens: { input: after.input - before.input, output: after.output - before.output },
    seconds: (Date.now() - start) / 1000,
    ...(error ? { error } : {}),
  };
}

/** A run as saved in pipeline/eval_runs/outfit/: ids and file names only, no photos (the repo is public). */
export type SavedRun = { model: string; set: "dev" | "test"; answers: PhotoAnswer[] };

/** The report for a saved run (0 Claude calls). On test, also recall for the items worn in no dev photo. */
export function scoreSavedRun(run: SavedRun, labels: Record<string, OutfitLabel>, items: SnapshotItem[]): string[] {
  const devItemIds =
    run.set === "test"
      ? new Set(Object.values(labels).flatMap((l) => (setOf(l) === "dev" ? l.items.map((i) => i.id) : [])))
      : undefined;
  return [`Set: ${run.set}`, ...report(run.answers, labels, items, { model: run.model, devItemIds })];
}
