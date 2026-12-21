# Design: outfit experiments

What was tried to make outfit detection better or cheaper, what it scored, and the one change that ships: step 2
picks its look-alikes from the whole category, keeping the piece's own subcategory whole ("keepsub"). The model
stays Opus. The experiments themselves, one by one, are in `experiments.md`.

## 1 Context & Scope

| Today                                                                                                    | After                                                                                                                           |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Step 2 = up to 16 items of the piece's subcategory (the whole category only if the subcategory is empty) | Its subcategory first (up to 16, never cut to make room), then the rest of its category until there are 12; each part by colour |
| A piece named with the wrong subcategory (boots called dress shoes) can never be matched                 | Its real item can still be in the list                                                                                          |
| Opus for both outfit steps                                                                               | Opus (Haiku and Sonnet measured: worse)                                                                                         |

**Goals:** find setups that find more worn items (recall) or cost less, and learn to compare them honestly.

**Out of scope:** prompt changes, the close-up, a colour filter, and Opus declining a photo.

**Constraints:** every comparison uses 2 runs per side, because two runs of the same setup differ by up to about 4
items. One dev run makes 1 + about 5 Claude calls per photo (step 1 + one step 3 call per piece), about 85 calls;
Haiku ≈ $0.06 a run, Opus ≈ $2.

## 2 High-Level Architecture

Only step 2 changes. Where the 69 worn items in the dev photos are lost, for the best setup (Opus W12, run 1):

```text
69 worn items
 └─ step 1 names a piece of its category:   68   (lost 1)
     └─ step 2 puts it in the look-alikes:   66   (lost 2)
         └─ step 3 picks it:                 55   (lost 11)
             └─ not "low", so suggested:     54   (lost 1)
```

- Step 1 (`analyzeOutfit`): names each worn piece, its type and colours.
- Step 2 (`candidatesFor`, **changed**): picks up to 16 of the piece's subcategory, filled to 12 from the rest of its category; no Claude call.
- Step 3 (`matchItem`): "which of these photos is the worn piece?", one call per piece.

## 3 Key Workflows

No change.

## 4 Component Design & Interfaces

**`web/src/lib/matching.ts` (`candidatesFor`): changed**

- Does: chooses the wardrobe items step 3 compares with one worn piece.
- Called by: `lib/ootd.ts` (the app) and `lib/outfitEval.ts` (the eval), so the eval measures the same rule.
- In → out: the piece's `type` ("shoes/dress_shoes") and `colors`, and the wardrobe → 12 to 16 items (fewer only
  if the category is small).
- Change: today, items of the subcategory only (the whole category if none), up to 16, by colour. After: up to 16
  of the subcategory by colour, then the rest of the category by colour until the list has 12
  (`MAX_CANDIDATES` = 16 stays; new `FILL_TO` = 12).
  Colour order is unchanged: main colour match first, then any shared colour, then the rest; ties keep wardrobe
  order.

Example: a piece named "black dress shoes"; the wardrobe has 3 dress shoes (1 black) and 5 boots (2 black):

```text
today:  [black dress shoe, dress shoe, dress shoe]                                   → the boots can't be found
after:  [black dress shoe, dress shoe, dress shoe, black boot, black boot, boot, boot, boot]
```

A piece named "pants" with 15 pants in the wardrobe: today and after, the same 15 pants (W12 would have cut 3).

The experiments used throwaway copies of the run loop (not in git).

## 5 Design Decisions & Trade-offs

### Results (dev, 69 worn items, recall of run 1 and run 2)

| Setup                                                                           | Recall       | Precision | $ / photo |
| ------------------------------------------------------------------------------- | ------------ | --------- | --------- |
| Haiku, today's step 2                                                           | 36, 40       | 73–77%    | 0.004     |
| Haiku, W16 (16 look-alikes, the rest of the category after its own subcategory) | 40, 41       | 66%, 72%  | 0.004     |
| Haiku, W12                                                                      | 42, 43       | 74–75%    | 0.004     |
| Haiku, W12, never cut its own subcategory                                       | 43, 43       | 72%       | 0.004     |
| Haiku, W8                                                                       | 41, 39       | 67%, 70%  | 0.004     |
| Haiku, drop "medium" picks                                                      | 25–28        | higher    | 0.004     |
| Haiku, W12 + a close-up of the piece in step 3                                  | 45, 45       | 76%, 82%  | 0.004     |
| Sonnet, W12                                                                     | 47, 47       | 85%       | 0.07      |
| **Opus, today's step 2 (the live app)**                                         | **50, 49\*** | 86–88%    | 0.13      |
| Opus, W12                                                                       | 54, 52       | 90%       | 0.14      |

\* In run 2 Opus declined to process one photo (outfit-003), which cost about 3 items; without it ≈ 52.

**Test set, once, Opus + W12** (run before the switch to keepsub) (16 photos, 62 worn items): recall 47/62 (76%; dev 75–78%), precision
85%, items never seen in dev 25/33 (76%), $0.12 a photo. It shows the level holds on new photos; it doesn't measure
the gain over today's step 2 (that would need two more test runs, and test is used once). Keepsub was decided
from dev, not from this run.

A colour filter (drop look-alikes that share no colour with the piece), worked out from the saved runs: lists shrink
from 12 to about 5, but the right item drops out of the list about 9 times a run.

### Core

**1. How a setup wins**

- Problem: two runs of the same setup differ by up to 4 items, so one good run proves nothing.
- Options:
  - Best single run.
  - Average of 2 runs, with a margin above the noise.
- Choice: the most right suggestions (recall) wins, if precision stays at 70% or more. It must beat the other setup
  by more than about 4 items on the average of 2 runs; a tie goes to the cheaper setup.
- Why: recall is what the user feels (items found); precision guards against a flood of wrong suggestions.
- Cost: two runs per setup, and small gains (2–3 items) can't be told from noise.

**2. Keep Opus; Haiku and Sonnet are not good enough**

- Problem: Haiku is 40 times cheaper.
- Options: Haiku, Sonnet, Opus, all with W12.
- Choice: Opus.
- Why: Opus finds about 10 more items than Haiku and 6 more than Sonnet, well above the noise, with the highest
  precision (90%). Haiku's extra mistakes are careless ones (Mary Jane shoes → combat boots), not hard ones.
- Cost: about $0.13 a photo; one photo a day ≈ $4 a month.

**3. Widen step 2 to the whole category, keeping the own subcategory whole**

- Problem: when step 1 names the wrong subcategory (boots called dress shoes), today's list never holds the right
  item: 0 of 4–5 such items per Opus run were in the list.
- Options:
  - Keep today's step 2 (up to 16 of the subcategory).
  - W12: the subcategory first, then the rest of the category, cut to 12.
  - Keepsub: the same, but never cut the own subcategory (up to 16), and fill to 12.
  - W16 or W8 (on Haiku W16 dropped precision below 70% once, W8 found fewer).
- Choice: keepsub.
- Why: on Opus W12 found about 2 items more per run (53 vs about 51 without the declined photo), a tie by rule 1;
  the user chose to widen anyway because it rescues wrong-subcategory pieces. Item by item (`experiments.md`), the
  wider list gained 3 finds (suede sneakers named "dress shoes" twice, a field jacket named "coat" once), and the
  cut to 12 lost 2 (chino trousers at place 14 of 15 pants, found both times today). Keepsub keeps the gains and
  never removes an item today's list has. On Haiku keepsub and W12 tied (43, 43 vs 42, 43).
- Cost: keepsub was not run on Opus; its lists equal W12's except for subcategories of more than 12 (where they
  equal today's), so its effect is read from those two. About 2.3 more photos per step 3 call (13.1 vs 10.8 on average, from replaying the dev pieces), likely ≈ +$0.02 a
  photo (W12 added 1.2 photos and $0.01).

**4. Step 3 is the limit, and photos alone can't fix most of it**

- Problem: 11 of the 15 lost items are lost in step 3, with the right item in the list.
- Options tried: a close-up of the piece (Haiku: +2.5 items, a tie); a colour filter (loses more right items than it
  removes noise). Not tried: more thinking effort; telling Claude how twins differ (needs more hand labels).
- Choice: stop here. Most step 3 misses are twins of the same kind and colour (grey fleece beanie vs grey knit
  beanie, white V-neck vs white crew-neck tee); the close-ups showed the boxes were right but the detail is only
  about 100 pixels in the photo.
- Why: the user confirms every suggestion anyway, and spots a twin at a glance.
- Cost: about 1 in 6 suggestions still needs a correction.

### Good to know

- Dropping "medium" picks loses 10–15 right items: "medium" is right 50–75% of the time.
- A scarf worn as a belt (prompt line idea) was skipped: it happens in one photo.
- Cropping the photo to the person (tried in the outfit eval) gave no gain either.
- Opus declined 1 of 31 photo runs; in the app that photo would get an error and no suggestions.

### Builder's call

Experiment scripts were throwaway (not in git); their run files are kept in `pipeline/eval_runs/outfit/experiments/`.

## 6 Failure Handling & Risks

| What can fail                                   | Effect                                   | How it's handled                                                                                        |
| ----------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| The wider list's gain is noise (15 dev photos)  | No real gain; ≈ +$0.01 a photo           | Accepted by the user; the Opus test run shows the level holds                                           |
| Opus declines a photo                           | No suggestions for that outfit           | Not handled here; seen 1 in 31 runs                                                                     |
| The real `candidatesFor` differs from the spike | Dev results don't describe what ships    | Replay the saved keepsub runs' pieces through it: the lists must be identical (free)                    |
| Keepsub was never run on Opus                   | Its Opus score is inferred, not measured | Its lists differ from W12's only for subcategories over 12; those pieces are listed in `experiments.md` |
| The wardrobe grows (a subcategory over 16)      | Its least similar items are cut          | Re-run the eval if that happens                                                                         |

## 7 Code Impact

- `web/src/lib/matching.ts`: `candidatesFor`, `MAX_CANDIDATES` (16) and new `FILL_TO` (12) (no SQL, no Claude call, no prompt).
- `web/tests/matching.test.ts`: tests for the new order and size.
- Eval run files: in `pipeline/eval_runs/outfit/` the two Opus dev runs of today's step 2 and the Opus + W12 test run;
  in `pipeline/eval_runs/outfit/experiments/` the run files of every experiment (photo names, item ids, scores; no photos).
- No new dependencies.
