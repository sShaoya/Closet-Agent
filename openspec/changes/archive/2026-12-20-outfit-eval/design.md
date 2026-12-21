# Design: outfit eval

## 1. Context & Scope

|                               | Today                                                                                                                     | After                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| How good is outfit detection? | Unknown: only felt while reviewing outfits on the phone                                                                   | `npm run eval:outfit` scores it on 31 labeled outfit photos                                                |
| Where a mistake comes from    | Unknown                                                                                                                   | Each worn item is checked at every step: named right, among the look-alikes, picked                        |
| Honest score                  | No held-back photos                                                                                                       | dev set for tuning, test set for the final score, plus a score for items never seen in dev                 |
| Claude's rules                | Subcategory rules in `subcategoryRules.json`; the colour rule only in Python code; the outfit step sees colour names only | All rules in `taxonomy.json`; the outfit step reads the same colour rule and colour meanings as the tagger |

**Goals**

- Score outfit detection per step and overall, on dev or test, with Haiku or Opus.
- Measure the outfit step before and after it gets the tagger's colour standard.

**Out of scope**

- The experiments (Haiku vs Opus, 16/12/8/4 look-alikes): the next change.
- Changing how the app matches, apart from the colour rules.
- The item-tagging dev/test split (issue 21 spec 5, for wardrobe photos).

**Constraints**

- Claude calls: one eval run = 1 call per photo (step 1) + 1 per worn piece (step 3): about 75 calls for the 15 dev
  photos, about 80 for the 16 test photos. Rough cost per dev run: Haiku about $0.10, Opus about $3–5.
- The eval never writes to the cloud or saves outfits. Photos and labels stay local (the repo is public).
- The tagger's prompt must stay byte-identical: moving the rules must not re-tag the wardrobe.

## 2. High-Level Architecture

```mermaid
flowchart LR
  cloud[(Supabase: items + photos)] -->|snapshot, read-only, once| snap[wardrobe snapshot<br/>items.json + photos]
  labels[outfit_labels.json<br/>items worn + dev/test] --> run
  snap --> run[eval run<br/>real step functions]
  tax[taxonomy.json<br/>names + rules] --> run
  run -->|Claude calls| answers[eval_runs/outfit/run.json]
  answers --> score[score<br/>no Claude] --> report[report in the terminal]
```

- **Snapshot**: copies the wardrobe (224 items' tags and their cloud photos) into a git-ignored folder, so every run
  sees the same wardrobe and the eval needs no cloud keys.
- **Split**: writes `split: dev | test` into each outfit photo's label, once.
- **Eval run**: runs steps 1–3 of the app's real detection code on each photo of a set; saves every answer.
- **Score**: reads saved answers and labels; prints the report. Re-scoring costs nothing.
- **taxonomy.json**: the one home of everything Claude follows: names, colour meanings, subcategory and colour rules.

## 3. Key Workflows

```mermaid
sequenceDiagram
  participant E as eval run
  participant C as Claude
  participant F as run file
  loop each photo in the set
    E->>C: step 1: what is worn? (photo + rules)
    C-->>E: pieces: type, colours, description
    Note over E: step 2: up to 16 look-alikes per piece (no Claude)
    loop each piece
      E->>C: step 3: which look-alike is it? (outfit + look-alike photos)
      C-->>E: id or none, confidence
    end
    E->>F: save pieces, look-alikes, picks, tokens, seconds
  end
  alt a Claude call fails
    E->>F: save the error for that photo, go on
  end
```

Scoring pairs each worn item (from the labels) with the piece that picked it, or else the piece whose look-alikes
contain it, or else the piece of the same subcategory, or else a piece of the same category (seen, but given the wrong
subcategory: boots called dress shoes); an item with no piece of its category is "not seen by step 1". (The
same-category step was added after the review, with the user: before it, a wrong subcategory looked like a missed
item.)

## 4. Component Design & Interfaces

**`pipeline/outfit_eval_snapshot.py`: new**

- Does: downloads every item (id, name, tags) and its photo from the cloud, read-only, into
  `database/outfit_eval/wardrobe-snapshot/`.
- Called by: you, once, and again on purpose after the wardrobe changes.
- In → out: cloud → `items.json` + `wardrobe/<name>` photos.

**`web/scripts/outfit-eval-split.mts`: new**

- Does: puts the 7 app-saved photos in dev, then tries many seeded random splits of the other 24 and keeps the one whose
  dev and test have the most similar mix of subcategories; writes `split` into `outfit_labels.json`.
- Called by: you, once. Refuses to run if any photo already has a split. New photos added later get `test`.

**`web/scripts/outfit-eval.mts` (run, score): new**

- Does: for each photo of `--set dev|test`, calls `analyzeOutfit`, `candidatesFor`, `matchItem` on the snapshot,
  with `--model` (default Haiku); saves answers to `pipeline/eval_runs/outfit/<run>.json`; then scores.
- `--score <run>` only scores a saved run (0 calls).
- Report: overall recall (worn items found) and precision (suggested items right), dollars and seconds per photo;
  per step: subcategory and colour agree with the item's tag, item among the look-alikes (and at which place), item
  picked, pieces missed; right-rate per confidence; on test also recall for items never worn in a dev photo.

**`web/src/lib/llm/outfit.ts` (matchItem): changed**

- Change: also returns Claude's raw pick before the low-confidence filter, so the eval can check whether "low"
  really means "often wrong". The app's behaviour is unchanged.

**`web/src/lib/llm/prompts/outfit.ts` (analyzeOutfitPrompt): changed**

- Change: adds the colour rule and each colour's meaning ("blue = navy, blue, light blue, denim") from `taxonomy.json`.
  Step 1 then names colours by the same standard as the tagger.

**`web/src/lib/taxonomy.json`: changed**

- Change: new `rules` section: `subcategories` (the text of `subcategoryRules.json`, which is deleted) and `colors`
  (the colour rule, moved out of `pipeline/vocab.py`). Python and web read both from here.

## 5. Design Decisions & Trade-offs

### Core

**1. Score every step, not only the end result**

- Problem: "3 of 4 right" says something failed, not where, so not what to fix.
- Options:
  - Overall only (recall, precision).
  - Overall plus a check per step for every worn item.
- Choice: both levels.
- Why: a wrong pick can start in step 1 (wrong name or colour), step 2 (item not among the look-alikes) or step 3
  (wrong choice); each has a different fix. Place in the look-alike list also shows, for free, whether 8 or 12
  would have been enough.
- Cost: matching worn items to pieces needs a pairing rule (section 3).

**2. dev / test split, balanced, with the 7 app photos in dev**

- Problem: a score on photos used for tuning looks better than the real one.
- Options:
  - Random, fixed once.
  - Picked by hand.
  - Balanced random: many seeded tries, keep the most similar mix of subcategories.
- Choice: balanced random, fixed once; the 7 photos saved in the app go to dev because earlier tuning saw them.
- Why: with 31 photos a plain shuffle can put most bags in one half; a hand pick can be biased without meaning to.
- Cost: no split can keep items apart (30 of 31 photos share items), so test also reports recall on items never
  seen in dev.

**3. All of Claude's rules in one file**

- Problem: the outfit step and the tagger name colours by different standards; the colour rule lives in Python code
  the web can't read, the subcategory rules in another file.
- Options:
  - Colour rule next to the subcategory rules (`subcategoryRules.json`).
  - Colour rule next to the colour names (`taxonomy.json`), subcategory rules stay apart.
  - All rules in `taxonomy.json`.
- Choice: all rules in `taxonomy.json` (the user's rule: rules belong together).
- Why: one home per fact; both steps read the same text; the tagger's prompt stays identical (no re-tag).
- Cost: a bigger file; the move must not change the tagger's prompt (snapshot test).

### Good to know

- The eval runs the web app's real step functions, so it tests the code the phone runs.
- A wardrobe snapshot: no cloud keys in the eval (it can't write), and runs stay comparable while the wardrobe grows.
- Every run's answers are saved: a new score later costs $0.
- Order: eval first, then a baseline run, then the colour rules, then a run after: the change proves itself.
- The answer key for an item's subcategory and colour is its cloud tag (Claude's tagger), not the hand labels: every
  item has one, and step 2 searches by it. Hand labels cover only some items (decided with the user).
- Noise: two Haiku runs of the same prompt differ by up to 4 items of recall, so every comparison uses two runs per side.

**Results (Haiku, dev, 69 worn items, two runs each)**

| Score                                     | Before | After (colour rules) |
| ----------------------------------------- | ------ | -------------------- |
| Recall                                    | 39, 39 | 36, 40               |
| Precision                                 | 68–72% | 73–77%               |
| Step 1 seen (its category)                | 67, 68 | 64, 63               |
| Step 1 subcategory right                  | 56, 58 | 54, 53               |
| Colour right, of seen (by hand)           | 76–78% | 76–77%               |
| Item in look-alikes, of right subcategory | 100%   | 100%                 |

Run files in `pipeline/eval_runs/outfit/` (named 2026-12-21 because the names used the UTC date then): before =
`-dev.json`, `-dev-4.json`; after = `-dev-2.json`, `-dev-3.json`. "Colour right, of seen" is worked out by hand from
the report's counts (main colour right ÷ seen); the report prints it out of all items.

Kept (the user's call): one colour standard, recall unchanged within the noise, precision up. Cost: step 1 doesn't
see about 4 more pieces. Most lost items are subcategory mistakes (11–16 per run), not unseen pieces.
A spike that cropped the photo to the person changed nothing beyond the noise.

### Builder's call

- `--model` with Haiku as default; `npm run eval:outfit -- --set dev`; report as a terminal table; run file names.

## 6. Failure Handling & Risks

| What can fail                                                    | Effect                         | How it's handled                                                                |
| ---------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------- |
| A Claude call fails or returns bad JSON                          | One photo has no answer        | Saved as an error for that photo, the run goes on; the report counts it         |
| The eval writes real data by mistake                             | Drafts or outfits in the cloud | No cloud keys and no database: it reads only the snapshot and local files       |
| The rules move changes the tagger's prompt                       | Wardrobe would need re-tagging | Prompt snapshot test must stay green                                            |
| The colour rules make step 1 worse elsewhere (e.g. misses a bag) | A silent regression            | Before/after runs compare every score, not just colour                          |
| Labels or snapshot photos land in git                            | Personal photos public         | Both live under git-ignored `database/`; run files hold ids and file names only |
| Small set: 1 item ≈ 1–2 points                                   | Noise read as progress         | Report shows counts next to percentages                                         |

## 7. Code Impact

- New: `pipeline/outfit_eval_snapshot.py` (the only part with cloud keys, as today: the web app never reads them);
  `web/scripts/outfit-eval-split.mts`, `outfit-eval.mts`; scoring in
  `web/src/lib/outfitEval.ts` (pure functions, unit-tested); `npm run eval:outfit` in `web/package.json`.
- Changed: `web/src/lib/taxonomy.json` (rules), `web/src/lib/vocab.ts` (reads rules), `web/src/lib/llm/prompts/outfit.ts`
  (colour standard), `web/src/lib/llm/outfit.ts` (raw pick), `pipeline/vocab.py` and `pipeline/tagger.py` (rules
  from `taxonomy.json`).
- Deleted: `web/src/lib/subcategoryRules.json`.
- Claude calls stay in `web/src/lib/llm/`; prompts in `web/src/lib/llm/prompts/`. No SQL. No new dependencies.
