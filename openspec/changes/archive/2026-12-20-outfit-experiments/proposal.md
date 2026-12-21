# Proposal: outfit experiments

## Why

The outfit eval (archived 2026-12-20) can now score outfit detection step by step. The next question: can detection
get better, or cheaper, by changing the model or the look-alike list? The live app uses Opus at about $0.13 a photo;
Haiku is about 40 times cheaper.

## What Changes

- Experiments on the 15 dev photos, each setup run twice (run-to-run noise is about ±4 items): wider look-alike lists
  (whole category, 16 / 12 / 8 items), dropping "medium" picks, Haiku vs Sonnet vs Opus, a close-up of each piece in
  step 3, and a colour filter (worked out from saved runs, no new calls). Results and decisions in `design.md`.
- The model stays Opus.
- Step 2 changes to **whole category, own subcategory kept**: the piece's subcategory first (up to 16, as today,
  never cut to make room), then the rest of its category until there are 12 items; each part ordered by colour.
  Today it is up to 16 items of the subcategory only (the whole category only when the subcategory is empty). On Opus
  the wider list (W12) found about 2 more items per run, mostly when step 1 named the wrong subcategory (boots called
  dress shoes), inside the noise; the user chose it for that reason. Keeping the own subcategory whole avoids the one
  loss W12's cut to 12 caused (chino trousers at place 14 of 15 pants).
- One eval run on the test photos with Opus + W12 (done before the keep-subcategory decision).

## Out of scope

- Prompt changes, the close-up, and a colour filter (tried, no clear gain).
- Showing the user two candidates when step 3 is unsure: a new change, if wanted.
- Handling Opus declining a photo (seen 1 in 31 runs).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `outfit-logging`: which wardrobe items are compared with a worn piece (the look-alikes).

## Impact

- Changed: `web/src/lib/matching.ts` (`candidatesFor`; up to 16 of the subcategory, filled to 12), `web/tests/matching.test.ts`.
  The eval uses the same function, so it measures the new rule with no change of its own.
- Claude calls: unchanged in number (1 + one per piece); each step 3 call sends on average about 2 more photos
  (13.1 vs 10.8; likely ≈ +$0.02 a photo on Opus).
- New eval run files in `pipeline/eval_runs/outfit/`, and every experiment's run file in its `experiments/` folder
  (photo names, item ids, scores; no photos). `experiments.md` describes each experiment. About $11 spent on
  experiments, about $2 more for the test run.

## Learning

Focus: building with AI.

1. Haiku is 40 times cheaper: how do you decide it's good enough to replace Opus, and on which scores?
2. Why run each experiment twice on dev and only once on test at the end?
3. Why might two changes that each helped not add up when combined?
