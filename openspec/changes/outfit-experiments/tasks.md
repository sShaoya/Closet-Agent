## 1. Experiments (done, dev, 2 runs each)

- [x] 1.1 Wider look-alike lists on Haiku: W16, W12, W12 without cutting its own subcategory, W8; dropping "medium"
- [x] 1.2 Models with W12: Haiku, Sonnet, Opus
- [x] 1.3 Close-up of each piece in step 3 (Haiku, W12); colour filter worked out from saved runs
- [x] 1.4 Opus with today's step 2 (`npm run eval:outfit -- --set dev --model claude-opus-5-5`, twice)

## 2. Widen step 2 (W12, then keepsub in group 4)

- [x] 2.1 Look-alikes come from the whole category, own subcategory first (cases 1, 2, 3)
  - Files: `closet-agent/web/tests/matching.test.ts`, `closet-agent/web/src/lib/matching.ts`
  - Interfaces: `candidatesFor(worn: { type; colors }, wardrobe: Item[]): Item[]` (unchanged signature)
  - Failing tests first: case 1 expects `[2, 3, 1, 4]` for `upper_body/coat` black; case 2 a black coat with
    grey coat 1 and black blazer 2 → `[1, 2]`, and boots named `shoes/dress_shoes` with 3 dress shoes and 5 boots →
    the 3 dress shoes then the 5 boots; case 3 a `shoes/boots` piece with hats and bags → only shoes. Run them and see
    them fail because the blazer and boots are missing.
  - Code: sort the subcategory's items by colour, then the rest of the category by colour, concatenate, cut.
- [x] 2.2 Cut to 12 (cases 4, 5)
  - Files: same
  - Failing test first: case 5, 16 bags (4 black) and 1 black hat, black bag piece → 12 ids, the first 4 are the black
    bags, no hat; it fails while `MAX_CANDIDATES` is 16.
  - Code: `MAX_CANDIDATES = 12`; case 4 then expects 12. (Replaced by 4.1: the own subcategory is no longer cut.)
- [x] 2.3 Replay check: the new code gives the lists the experiments measured (case 7)
  - Files: a throwaway script in the session scratchpad (not committed)
  - For every piece in `spike-widen-12-{opus,haiku}-dev{,-2}.json` (now `experiments/{opus,haiku}-w12-dev-{1,2}.json`), compare `candidatesFor` ids with the saved
    `lookalikes` against `database/outfit_eval/wardrobe-snapshot/items.json`; report mismatches (must be 0). No
    Claude calls.

## 3. Confirm and record

- [x] 3.1 One Opus run on the test photos (case 8): `npm run eval:outfit -- --set test --model claude-opus-5-5`
  - Say the cost first (about 16 photos, about 80 calls, ≈ $2); run once; add its numbers to `design.md` results.
- [x] 3.2 Move the `spike-*.json` run files out of `pipeline/eval_runs/outfit/` to the session scratchpad; keep the
      real `npm run eval:outfit` run files

## 4. Keep the own subcategory whole (keepsub, decided after the item-by-item comparison)

- [x] 4.1 Up to 16 of the own subcategory, never cut to make room; fill to 12 from the rest (cases 4, 5, 9)
  - Files: `closet-agent/web/tests/matching.test.ts`, `closet-agent/web/src/lib/matching.ts`, `closet-agent/web/src/lib/types.ts` (comment)
  - Failing test first: case 5, 16 bags → 16 (failed: got 12). Case 9 passed already (W12 fills the same way).
  - Code: `MAX_CANDIDATES` back to 16, new `FILL_TO = 12`.
- [x] 4.2 Replay check for keepsub (case 10): 136 pieces, 0 different lists

## 5. Keep the experiments

- [x] 5.1 `experiments.md` in this change: each experiment's question, setup, scores and lesson, and the item-level findings
- [x] 5.2 Move every experiment run file to `closet-agent/pipeline/eval_runs/outfit/experiments/` (photo names, item ids, scores; no photos)
