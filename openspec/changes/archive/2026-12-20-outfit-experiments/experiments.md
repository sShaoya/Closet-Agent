# Experiments: outfit detection, better or cheaper?

What was tried, one experiment at a time, with its scores and what it taught. The decisions that came out of them are
in `design.md`.

## How to read the scores

- **Photos:** the 15 dev photos, with 69 worn items labeled by the user. The 16 test photos were used once, at the end.
- **Recall:** worn items the app suggested ÷ 69. Example: 54/69 means 54 of the 69 worn items were suggested.
- **Precision:** right suggestions ÷ all suggestions. Must stay at 70% or more.
- **Noise:** two runs of the same setup differ by up to about 4 items (Haiku), because Claude doesn't answer the
  same way twice. So every setup ran twice, and a setup wins only if its 2-run average is more than about 4 items
  better. A tie goes to the cheaper setup.
- **Steps:** step 1 names the worn pieces (1 Claude call per photo); step 2 picks look-alikes from the wardrobe (no
  call); step 3 asks "which of these is it?" (1 call per piece). A lost item is blamed on the first step that failed.
- **Names:** W16 / W12 / W8 = the piece's subcategory first, then the rest of its category (each by colour), cut to
  16 / 12 / 8. Keepsub = W12, but its own subcategory is never cut (up to 16).
- **Run files:** in `closet-agent/pipeline/eval_runs/outfit/` (today's setups, and the test run, which used W12) and its `experiments/` folder (the
  rest). Each holds photo names, item ids, Claude's answers and tokens, no photos. Re-score one for free with
  `npm run eval:outfit -- --score <file>`.

## All experiments

| #   | Question                                                                                | Answer                                                                      | Setup                                             | Recall      | Precision  | $ / photo | Run files                                                   |
| --- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------- | ----------- | ---------- | --------- | ----------------------------------------------------------- |
| 0   | Where do we start?                                                                      | Haiku finds 38 of 69 on average                                             | Haiku, today's step 2                             | 36, 40      | 73–77%     | 0.004     | `2026-12-21-claude-haiku-5-5-dev-2`, `-3`                   |
| 1   | Does a wider list help?                                                                 | Yes, +2.5 items, but precision fell to 66% once                             | Haiku, W16                                        | 40, 41      | 66% ✗, 72% | 0.004     | `experiments/haiku-w16-dev-*`                               |
| 2   | Is 16 too many?                                                                         | Yes: 12 beat 16 (+2) and kept precision                                     | Haiku, W12                                        | 42, 43      | 75%, 74%   | 0.004     | `experiments/haiku-w12-dev-*`                               |
| 3   | Should the own subcategory never be cut?                                                | No difference on Haiku (a tie); on Opus it keeps items W12 cut (chinos #79) | Haiku, keepsub                                    | 43, 43      | 72%        | 0.004     | `experiments/haiku-keepsub-dev-*`                           |
| 4   | Is 8 enough?                                                                            | No: fewer items, precision 67% once                                         | Haiku, W8                                         | 41, 39      | 67% ✗, 70% | 0.003     | `experiments/haiku-w8-dev-*`                                |
| 5   | Can we drop "medium" picks?                                                             | No: loses 10–15 right items                                                 | Haiku, today and W16, "medium" treated as "low"   | 25–28       | higher     | 0.004     | worked out from runs 0–1 (no calls)                         |
| 6   | Is a mid-price model enough?                                                            | No: 6 fewer items than Opus                                                 | Sonnet, W12                                       | 47, 47      | 85%        | ≈ 0.07    | `experiments/sonnet-w12-dev-*`                              |
| 7   | How much better is the best model?                                                      | About 10 more items than Haiku, best precision                              | Opus, W12                                         | 54, 52      | 90%        | 0.14      | `experiments/opus-w12-dev-*`                                |
| 8   | Is the live app already as good?                                                        | Nearly: about 2 items fewer than W12, a tie                                 | Opus, today's step 2                              | 50, 49\*    | 88%, 86%   | 0.13      | `2026-12-20-claude-opus-5-5-dev`, `-dev-2`                  |
| 9   | Does a close-up help step 3?                                                            | No clear gain: +2.5, a tie; twins still missed                              | Haiku, W12 + the piece cut out and enlarged       | 45, 45      | 76%, 82%   | 0.004     | `experiments/haiku-w12-closeup-dev-*`                       |
| 10  | Does cropping to the person help? (from the outfit eval)                                | No: same as without the crop                                                | Haiku, today, photo cropped to the person         | 36, 37      | 69%, 71%   | 0.003     | `experiments/haiku-person-crop-dev-*`                       |
| 11  | Can colour remove noise?                                                                | No: the right item drops out about 9 times a run                            | Drop look-alikes sharing no colour with the piece | see below   |            |           | worked out from runs 2 and 7 (no calls)                     |
| 12  | Does it hold on new photos?                                                             | Yes: 76%, the same level as dev                                             | Opus, W12, **test photos, once**                  | 47/62 (76%) | 85%        | 0.12      | `2026-12-20-claude-opus-5-5-test`                           |
| 13  | Does the order of the list matter?                                                      | Hardly: shuffled lists found 2 fewer, inside the noise                      | Haiku, keepsub, each list shuffled at random      | 40, 42      | 68%, 69%   | 0.004     | `experiments/haiku-keepsub-shuffled-dev-*`                  |
| 14  | Can we drop only colours that can't be confused (black keeps grey, brown, blue, green)? | No: lists only 1 shorter, the right item lost 8 times in 5 runs             | Keepsub lists with a "near colours" filter        | —           | —          | —         | worked out from the 5 Opus runs of rows 7, 8, 12 (no calls) |

\* In run 2 Opus declined one photo (outfit-003), which cost about 3 items; without it ≈ 52.

Sonnet's cost is worked out by hand at $2 / $10 per million input / output tokens: the eval has no Sonnet price.

## Added 2026-12-30: one rule, filled to 16

Keepsub needed two numbers (keep up to 16 of the own subcategory, fill to 12). One number is easier to explain: up to 16
look-alikes, own subcategory first. That is W16 (row 1), which was only ever tried on Haiku. Tried on Opus 5.6, 15 dev
photos, two runs each:

| Setup             | Recall | Precision | $ / photo | Photos per step 3 call | Run files                                  |
| ----------------- | ------ | --------- | --------- | ---------------------- | ------------------------------------------ |
| Opus 5.6, keepsub | 57, 57 | 93%, 92%  | 0.15      | 13.2                   | `2026-12-22-claude-opus-5-6-dev`, `-dev-2` |
| Opus 5.6, W16     | 58, 56 | 94%, 92%  | 0.16      | 15.9                   | `experiments/opus56-fill16-dev-*`          |

The pass mark, set before the runs: 53 items or more on average, and precision of 88% or more. **Result: a tie, so the
simpler rule won.** The extra places held no right item that keepsub missed, and Opus made no wrong pick from them.
Not run on the test photos or with the other models.

What the wider list is worth, checked by replaying the lists: with Opus 5.6, 3 of the 57 items found in each run (black
boots #104 and #105, sneakers #121) were not in the original list (own subcategory only). For Opus 5.5, going from the
original list (50, 49) to keepsub (56, 54) gained a net 11 items over two runs, but only 1 came from the list; 3 came
from the photo that failed, and a net 7 (10 gained, 3 lost) from a different answer by Claude.

## What each experiment taught

**1–4. The list size.** A wider list puts more right items in it, but step 3 gets more chances to pick a wrong one.
W16 lost precision; W8 cut right items; W12 was the best Haiku size (+4 over today, at the noise line). Keepsub and
W12 tied on Haiku.

**5. "Medium" picks are worth keeping.** "Medium" is right 50–75% of the time; dropping them lost 10–15 right items.

**6–8. The model matters most.** Opus found about 10 items more than Haiku and 6 more than Sonnet, far above the
noise, with the best precision. Haiku's extra misses are careless (Mary Jane shoes → combat boots; brown cargo
shorts → green shorts), not hard. Haiku is 40 times cheaper, but not good enough.

**7 vs 8. The wider list on Opus.** About 2 items more per run: a tie by the rule. Item by item:

| Item                             | Today (2 runs) | W12 (2 runs) | Why                                                                                           |
| -------------------------------- | -------------- | ------------ | --------------------------------------------------------------------------------------------- |
| Suede retro sneakers #121        | 0              | 2            | Step 1 said "dress shoes"; only the wider list had it                                         |
| Field jacket #255                | 1              | 2            | Step 1 once said "coat"; only the wider list had it                                           |
| Chino trousers #79               | 2              | 0            | Place 14 of 15 pants: W12's cut to 12 removed it                                              |
| Chelsea boots #104, #105         | 0              | 0            | Called "dress shoes"; W12 put them in the list (place 7–8), but Opus still picked derby shoes |
| 6 more for W12, 1 more for today |                |              | Same list, a different pick, or the declined photo: luck                                      |

So the wider list gained 3 finds and the cut lost 2. Keepsub keeps the gains and drops the loss: its lists are W12's
for small subcategories and today's for subcategories over 12. Replaying the saved pieces (no calls) shows keepsub
puts back the chinos #79 and corduroy trousers #254 on dev, and pants #215 on 3 test photos (place 14 of 15, cut by
W12 each time). Keepsub itself was not run on Opus. Its lists are longer: 13.1 photos per step 3 call on average, vs 10.8 today and 11.9 for W12.

Why keepsub should score about the same as W12 on Opus, without running it: step 3 makes one Claude call per piece,
and each call sees only that piece's list. So the found items can be split by the piece's subcategory size, and each
group read from the setup whose lists keepsub copies (found / items in the group, from the 4 saved Opus runs):

| Group                                          | Keepsub's list is | Today (2 runs) | W12 (2 runs) |
| ---------------------------------------------- | ----------------- | -------------- | ------------ |
| Subcategory of 12 or fewer (e.g. dress shoes)  | W12's             | 24/34, 24/32   | 27/34, 27/34 |
| Subcategory of more than 12 (e.g. pants, bags) | today's           | 26/33, 25/31   | 27/34, 25/33 |

Today's run 2 is low partly because of the declined photo. Estimate for keepsub: about 27 + 25–26 ≈ 52–53, the
same as W12 (53). So keepsub is not measured to be better; it removes a failure that W12 makes for sure (an item at
place 13–16 of a big subcategory can never be found), which happens too rarely in 15 photos to move the score. Two
Opus keepsub runs (about $4) would turn the estimate into a measurement.

**9. Close-ups help careless misses, not twins.** Step 1 also drew a box around each piece; step 3 got that part
enlarged. The boxes were right, but the crops are blurry: a hat or a shoe is only about 100–150 pixels in the photo.
It fixed some misses (derby shoes, cargo shorts, a Chelsea boot) and caused others: +2.5 items, a tie.

**10. Cropping to the person** didn't help either (outfit eval).

**11. A colour filter drops right items.** Lists shrink from 12 to about 5, but the right item falls out about 9
times a run (Haiku 121 → 102, Opus 130 → 113 over 2 runs). Step 1's colour mistakes are mostly neighbours: grey ↔
white, black ↔ grey or brown, red ↔ orange, navy (blue) ↔ black, brown ↔ olive (green). And the pieces Opus confuses
have the same colour anyway.

**12. The test photos** gave the same level as dev (76% vs 75–78%). This confirms the level, not the gain over today.

**13. Order hardly matters.** Right items near the top are picked more often, but that is because they are the easy
ones (their colour matches). With every list shuffled, recall was 40, 42 against 43, 43: inside the noise. Precision fell a little
(68–69% vs 72%). Colour
order stays: it costs nothing.

**14. A softer colour filter doesn't pay.** Dropping only far colours shortens lists by 1 on average, because the
list fills back up to 12 from other subcategories. It still loses right items whose colour sits between two
families: an olive skirt you labeled grey (Claude's tag: green) was lost 4 times. Colours are left to Claude's
tags, one source for the whole wardrobe; your hand labels are only the answer key. A fresh tagging eval (204 Haiku
calls, $0.09) gave subcategory 100%, main colour 91.2%, pattern 95.1%, the same as the saved run.

## Where Opus loses items

For Opus W12, run 1:

```text
69 worn items
 └─ step 1 names a piece of its category:   68   (lost 1: a white sling bag, never seen in 4 runs)
     └─ step 2 puts it in the look-alikes:   66   (lost 2)
         └─ step 3 picks it:                 55   (lost 11)
             └─ not "low", so suggested:     54   (lost 1)
```

Step 3 is the limit, and most of its misses are twins of the same kind and colour, missed by every model:

| Worn                   | Picked instead              |
| ---------------------- | --------------------------- |
| Grey fleece beanie #22 | Grey knit beanie #210       |
| White V-neck tee #178  | White crew-neck tee #177    |
| White cropped tee #267 | White crew-neck tee #177    |
| Black chino shorts #92 | Black Bermuda shorts #85    |
| Brown wrap coat #137   | Brown belted wrap coat #218 |
| White sweater #174     | Grey sweater #167           |

Ideas not tried: more thinking effort in step 3; writing down how twins differ (needs more hand labels); showing the
user the top 2 when step 3 says "medium" (a product change, a new change if wanted).

## Cost

About $11 for the dev experiments and $2 for the test run.

## Where things are

Local only (git-ignored, in `closet-agent/database/outfit_eval/`, because it holds personal photos):

| What                                                                                  | Where                                                         |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| The 31 outfit photos                                                                  | `outfit-NNN.jpg` / `.jpeg`                                    |
| The answer key: the items worn in each photo, and each photo's set (`dev` or `test`)  | `outfit_labels.json`                                          |
| The wardrobe as the eval sees it (items and their photos, copied from the cloud)      | `wardrobe-snapshot/items.json`, `wardrobe-snapshot/wardrobe/` |
| The pages used to look at the results (open in a browser; they show the photos above) | `pages/` (below)                                              |

| Page in `pages/`                 | What it shows                                                                                |
| -------------------------------- | -------------------------------------------------------------------------------------------- |
| `haiku-step1-not-seen.html`      | Items Haiku's step 1 didn't name, in 4 runs (before and after the colour rules)              |
| `opus-step1-not-seen.html`       | The same for Opus (today and W12, 4 runs)                                                    |
| `step3-wrong-picks.html`         | Step 3 misses for Haiku, Sonnet and Opus (W12): the worn item, and what was picked instead   |
| `closeups.html` (+ `itemcrops/`) | The close-ups Haiku cut out in experiment 9                                                  |
| `step1-colour-wrong.html`        | Seen items whose main colour step 1 got wrong, and the colour-filter what-if (experiment 11) |
| `opus-today-vs-w12.html`         | Item by item: Opus with today's step 2 vs W12 (experiments 7 and 8)                          |

In git: the run files (see "How to read the scores") and this file. The scripts that made the pages and the
experiment runs were throwaway and are not kept; each page was built from the run files.
