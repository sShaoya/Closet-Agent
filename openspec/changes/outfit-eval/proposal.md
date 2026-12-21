# Proposal: outfit eval

## Why

Nobody knows how well outfit detection works: mistakes are only felt while reviewing outfits on the phone, and a
wrong suggestion doesn't say which step caused it. 31 outfit photos are already labeled with the items worn
(local, git-ignored), but nothing scores the app against them, and none are held back as an honest test.

The outfit step also names colours by a looser standard than the wardrobe tagger: it sees the colour names but not
what each covers ("blue = navy, …") or the colour rule. A different colour pushes the right item down the look-alike
list. Measuring first, then fixing, shows whether the fix helps.

## What Changes

- A wardrobe snapshot (items + cloud photos, read-only, git-ignored) so the eval needs no cloud access.
- A one-time balanced dev/test split of the outfit photos; the 7 photos saved in the app go to dev.
- `npm run eval:outfit`: runs the app's real detection steps on dev or test with Haiku (default) or another model,
  saves every answer, and reports recall, precision, cost and time per photo, per-step checks, confidence honesty,
  and on test the recall for items never seen in dev. Re-scoring a saved run makes no Claude calls.
- All of Claude's rules move into `taxonomy.json` (subcategory rules and the colour rule); the tagger's prompt stays
  identical.
- The outfit step gets the same colour standard as the tagger. A Haiku dev run before and after measures it.

## Capabilities

### New Capabilities

- `outfit-evaluation`: scoring outfit detection against labeled photos: split, per-step and overall scores, saved runs.

### Modified Capabilities

- `wardrobe-catalog`: the taxonomy file also holds Claude's rules (subcategory rules and the colour rule).
- `outfit-logging`: worn pieces get their colours by the same standard as the wardrobe.

## Impact

- New: `pipeline/outfit_eval_snapshot.py`, `web/scripts/outfit-eval-split.mts`, `web/scripts/outfit-eval.mts`,
  `web/src/lib/outfitEval.ts`.
- Changed: `taxonomy.json`, `vocab.ts`, `prompts/outfit.ts`, `llm/outfit.ts` (`matchItem` also returns the raw pick),
  `pipeline/vocab.py`, `pipeline/tagger.py`. Deleted: `subcategoryRules.json`.
- Claude calls: none in the app per photo change; eval runs about 75 calls on dev (Haiku about $0.10). This change
  makes 2 dev runs (before and after the colour rules).

**Out of scope:** Haiku vs Opus and 16/12/8/4 look-alikes (next change); other matching changes; the dev/test split for
wardrobe item labels.

## Learning

Focus: **building with AI**. Questions to answer without looking when the change is done:

1. Why does a score on the photos you tuned with look better than the real score, and how does this eval keep the test
   honest even though dev and test share items?
2. The app suggested the wrong jeans: how do the per-step scores tell you whether to fix the outfit prompt, the
   look-alike rule, or the "which of these?" step?
3. Why measure before adding the colour rules to the outfit step, and what would you check besides colour accuracy?
