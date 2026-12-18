# Design: subcategory flow

## 1 Context & Scope

The rules from `subcategory-rules` said what each subcategory is, but not which one wins when two fit. Example: a long
down vest is `down` (fill), `vest` (no sleeves) and `coat` (long). The user replaced the lists with **decision flows**:
ordered steps per category, where the first "yes" wins.

| Today (v3 rules)                                       | After                                                               |
| ------------------------------------------------------ | ------------------------------------------------------------------- |
| Groups of definitions, no order between groups         | Numbered steps per category; each step ends "other → go to step N"  |
| One text for every category                            | Step 0 picks the category; each category's steps sit in its own tag |
| `rainjacket`, `hoodie`, `leather_shoes`; no skirt rule | `raincoat`, no `hoodie`, `dress_shoes`; skirts get step 1           |
| 204/204 on the wardrobe photos                         | 204/204 must stay (upper 82/82, lower 38/38, shoes 25/25 × 2 runs)  |

**Goals**

- One right answer for every item that fits two rules, decided by the user's order.
- The same text for the tagger and the outfit-photo step (unchanged from `subcategory-rules`).

**Out of scope**

- A `flow` field where Claude writes its steps before answering (tried; see 5, follow-up).
- Rules for accessories and dresses.
- Colours and pattern (`improve-color-pattern-accuracy`).

**Constraints and LLM calls**

- Per user action nothing changes: tagging = 1 Haiku call per photo; outfit photo = 1 Opus call + 1 per worn piece.
- One-off: re-tag all 204 items (204 Haiku calls) and the outfit-photo check (8 saved outfit photos, 32 pieces; 2 runs × 16 calls = 32 Opus calls).

## 2 High-Level Architecture

```mermaid
flowchart LR
  R["subcategoryRules.json<br/>step 0 + tagged flows"] --> T["tagger.py PROMPT"]
  R --> O["prompts/outfit.ts<br/>analyzeOutfitPrompt"]
  F["wardrobe folders"] --> V["vocab.py TAXONOMY"] --> T
  T --> DB["items.subcategory"]
  O --> M["matching.ts candidatesFor"]
  DB --> M
```

- `subcategoryRules.json`: the one rules text (same file as today, new content).
- `tagger.py`: adds the text to the wardrobe-photo prompt (no code change).
- `prompts/outfit.ts`: adds the same text after the list of types (no code change).
- Wardrobe folders: the subcategory names. Renaming a folder renames the class Claude may choose.
- `matching.ts`: looks for a worn piece only among items with the same subcategory, so both prompts must agree.

## 3 Key Workflows

How one item goes through the text. Example: the long brown Rains coat.

```mermaid
sequenceDiagram
  participant C as Claude (tagger)
  C->>C: Step 0: a coat worn on the body → upper_body
  C->>C: <upper_body> step 1 fabric: PU rain fabric, any length?
  alt yes
    C-->>C: raincoat, stop (length is never checked)
  else no
    C->>C: step 2 occasion → step 3 shape → step 4 length (pockets)
  end
```

Error branch: Claude can still skip ahead when its own name for the item matches a later line ("rain **coat**" →
`coat`). The text can't force the order; it only makes it likely. See 6.

## 4 Component Design & Interfaces

**`closet-agent/web/src/lib/subcategoryRules.json`: changed**

- Does: holds the rules text as `{"rules": "..."}`.
- Called by: `pipeline/tagger.py` (`read_rules`), `web/src/lib/llm/prompts/outfit.ts` (import).
- In → out: nothing → one string: step 0, then `<upper_body>`, `<lower_body>`, `<shoes>` with numbered steps, then
  "Accessories and dress: no rules".
- Change: the v3 text is replaced by the text that scored 82/82, 38/38, 25/25 and 51/51 + 8/8 in `experiments.md`.

**Wardrobe folders, cloud items and labels: changed (done during the experiments)**

- `upper_body/hoodie` removed (2 thin zip-ups → `jacket`); `upper_body/rainjacket` → `raincoat`;
  `shoes/leather_shoes` → `dress_shoes`. Each with backups; listed in `experiments.md`.

**`pipeline/import_wardrobe.py --retag`: unchanged, run once**

- Re-tags all 204 items in place with the new text: 204 Haiku calls. Outfits keep their links.

## 5 Design Decisions & Trade-offs

### Core

**1. Ordered steps, written as "other → go to step N"**

- Problem: v3 listed groups; when an item fit two groups, Claude picked one by feel.
- Options:
  - A: steps that end "other → go to step N" (the user's format).
  - B: one sentence "first group that fits wins", then lists (shortest).
  - C: one yes/no question per subcategory.
- Choice: A.
- Why: on 10 text questions all three scored 10/10, but on photos A kept the zip-up sun hoodie in step 3 while B sent
  it to `jacket` twice. The steps make the order visible at each line.
- Cost: a few more lines than B; a longer prompt can make outfit photos miss small items (issue #20).

**2. Step 0 and one tag per category**

- Problem: "knitwear → sweater" turned 3 knit beanies into `upper_body/sweater`: a rule leaked out of its category.
- Options:
  - Add "not hats" to the sweater line.
  - Step 0 (choose the category first), and each category's steps inside its own tag.
- Choice: step 0 + tags (the user asked that each category's rules apply only to itself).
- Why: one line fixes every future leak, not only hats. Beanies: 3 wrong → 0, both runs.
- Cost: tags did not stop text in one section from changing answers in another; they moved the errors (see 6).

**3. The user's rules, written as what a photo shows**

- Problem: a rule Claude can't see in the photo is a guess ("polyester with PU", "hip length" with no body).
- Choice, by the user, each worded by its visible cue:
  - knitwear (knitted from yarn) **with sleeves** → sweater; sleeveless knit → tops; sweater vest → vest.
  - t-shirt = smooth jersey or sweatshirt fabric pulled on over the head, any sleeves, hoods and polos too (added
    after review: long-sleeve tees, sweatshirts, pullover hoodies and polos otherwise fell through to jacket).
  - raincoat = PU-coated rain fabric (matte, slightly rubbery, like Rains), any length.
  - jacket vs coat by the side pockets ("pockets sit at the hip").
  - skirts first and strict (one opening, no crotch seam); then ≤ knee → shorts; denim → jeans; else pants.
  - shoes: sandal (open toe or back) → running_shoes → sneaker (high-tops too) → boots → dress_shoes.
- Why: each line was tested on the photos it decides (`experiments.md` 2–4).
- Cost: length from a product photo stays the weakest judgment.

**4. Class names follow how Claude names the item**

- Problem: when Claude's own word matches another class ("rain **coat**", "sun **jacket**"), the word beats the steps.
- Choice: rename `rainjacket` → `raincoat`; remove `hoodie` (the user's two hoodies are thin zip-ups);
  `leather_shoes` → `dress_shoes` (slip-on flats and Mary Janes count).
- Why: after `raincoat` the Rains coat was right in every run.
- Cost: a rename moves folders, cloud rows, Storage keys and labels; the name is part of the prompt, so a rename can
  move other items (`dress_shoes` first sent a rugged lace-up to `boots`, fixed with "rugged lace-ups" in step 5).

### Good to know

- No accessory rules: the 6 types don't overlap; all 51 were right without rules.
- Every v3 exception protected a photo; dropping one in the rewrite broke that photo. Keep them unless a test says no.
- An item that flips between versions: look at its photo first (the tiny black cardigan photo, replaced → 82/82).
- Haiku 10/10 on text questions says little: photos are harder because the cue must be seen first.

### Builder's call

- JSON shape of `subcategoryRules.json`; test updates; experiment files kept in this change folder.

## 6 Failure Handling & Risks

| What can fail                                    | Effect                                             | How it's handled                                       |
| ------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------ |
| A borderline item flips (cardigans, long coats)  | One item in the wrong tab                          | 2 runs per check; the user moves the photo or fixes it |
| Text in one section changes another section      | A right item goes wrong after an edit              | Any rules edit re-runs all 204 photos, twice           |
| Longer text: outfit photos miss small items      | A worn bag not found                               | Outfit-photo check (32 Opus calls) before shipping     |
| Tags in the cloud still v3 until the re-tag      | Ex-hoodies show as raincoat                        | Re-tag right after the text ships                      |
| Cloud folders renamed, live app still on v3 text | Outfit photo: Rains coat typed `coat`, "not found" | Merge and deploy right after this change               |

## 7 Code Impact

- `closet-agent/web/src/lib/subcategoryRules.json`: new rules text.
- `closet-agent/pipeline/tests/test_tagger.py`: `test_shared_rules_cover_every_group` checks the new step 0 and tags.
- `openspec/specs/wardrobe-catalog/spec.md`: the rules requirement names the new classes and the flow (delta spec).
- No new dependencies. No SQL change. Prompts stay in `subcategoryRules.json`; LLM calls unchanged.
