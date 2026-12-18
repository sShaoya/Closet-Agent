# Test plan: subcategory flow

## For you (approve this part)

| What must not go wrong                                     | What would happen                                        | How it's checked                                                                                        | Cases |
| ---------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----- |
| The shipped text isn't the one that scored 204/204         | Wrong tags we never measured                             | The file is built from the experiment's text files and compared word for word                           | 1     |
| The rules name a class that has no folder (or the reverse) | Claude is told "→ rainjacket" but can only pick raincoat | Unit test: every class after "→" in the rules is a real folder, and each category has a tag             | 2     |
| The new text makes real tagging worse                      | Clothes in the wrong tab                                 | Real Claude: re-tag all 204, folder vs tag report must be 204/204; eval before/after                    | 5, 6  |
| The longer text makes outfit photos worse                  | "Not found" for pieces that are in the wardrobe          | Real Claude: 8 saved outfit photos (32 pieces) × 2 runs; at least 30 of 32 pieces get their item's type | 7     |
| The two prompts drift apart                                | Matching looks in the wrong subcategory                  | Existing unit tests: both prompts contain the file's text word for word                                 | 3, 4  |
| Tagging runs without the rules file                        | Tags made without rules, no warning                      | Existing unit test: missing file stops with an error naming it                                          | 8     |

**Not tested, and why**

- Clothes you don't own yet (long down vest, knitted blazer): only text questions can test them (10/10 in all three
  formats, `experiments.md` 1); photos are harder, so this is weak evidence.
- Whether Claude follows the steps on every new photo: the text makes the order likely, not certain (`design.md` 6).

**Manual checks**

- [x] Wardrobe page after the re-tag (real app, checked by the user 2026-12-17): Raincoat and Dress shoes tabs, no Hoodie tab, the two zip-ups under
      Jacket, the knit beanies under Hats (case 9)
- [ ] Send a photo of yourself wearing a raincoat or dress shoes: the row has the new type (case 10, after deploy)

## For the builder

Spec: `specs/wardrobe-catalog` (WC), requirement "Subcategories follow the user's written rules". Code: the text in
`web/src/lib/subcategoryRules.json`, read by `pipeline/tagger.py` (`read_rules`, `PROMPT`) and
`web/src/lib/llm/prompts/outfit.ts` (`analyzeOutfitPrompt`). Existing tests: `pipeline/tests/test_tagger.py`
(`test_read_rules_returns_the_text`, `test_read_rules_missing_file_names_it`, `test_shared_rules_cover_every_group`,
`test_prompt_ends_with_the_shared_rules`), `web/tests/llm-outfit.test.ts` ("analyze prompt adds the shared subcategory
rules after the types"). Real-Claude scripts from the experiments: scratchpad `flowexp/runall3.py`,
`outfitcheck/check.test.ts`.

| #   | Test case                                                                                                                                                                                                                                                                                                                                  | Scenario                                                                                                                         | Technique        | Level                                | Existing / new                    | Why it's needed                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------- |
| 1   | The JSON's rules equal the experiment's text (step 0 + tags + `upper_final.txt`, `lower_v1.txt`, `shoes_v2.txt`), compared by script                                                                                                                                                                                                       | Whole wardrobe                                                                                                                   | Equivalence      | manual (script diff)                 | new                               | A hand-copied text that differs from the measured one                           |
| 2   | `test_shared_rules_cover_every_group` (rewritten): the rules contain the step-0 sentence and the tags `<upper_body>`, `<lower_body>`, `<shoes>`; every name after "→" is in `TAXONOMY` for that tag's category, and every `TAXONOMY` subcategory of those 3 categories appears after an "→"                                                | Long raincoat; High-top sneaker; Fleece cardigan                                                                                 | Boundary (names) | unit (py)                            | changed (existing test rewritten) | A rename on disk the rules don't follow (rainjacket/raincoat), or a missing tag |
| 3   | `test_prompt_ends_with_the_shared_rules`                                                                                                                                                                                                                                                                                                   | (same text both sides)                                                                                                           | Equivalence      | unit (py)                            | existing                          | Rules not reaching the tagger                                                   |
| 4   | "analyze prompt adds the shared subcategory rules after the types"                                                                                                                                                                                                                                                                         | (same text both sides)                                                                                                           | Equivalence      | unit (ts)                            | existing                          | Outfit prompt drifting from the tagger                                          |
| 5   | Real re-tag of all 204 items (`import_wardrobe.py --retag`), then a folder vs tag report from the cloud through a new connection: 204/204, ids and outfit links unchanged; named photos: Rains coat → raincoat, ribbed tanks → tops, 3 beanies → hats, high-top → sneaker, fleece cardigan → fleece, denim shorts → shorts, clogs → sandal | Whole wardrobe; Long raincoat; Sleeveless knit top; Knit beanie; High-top sneaker; Fleece cardigan; Denim shorts; Backless clogs | Equivalence      | integration (real Claude, 204 calls) | new run                           | The text failing on the real path, or the re-tag breaking outfits               |
| 6   | `npm run eval` before, refresh the cache (about 119 calls), after: subcategory accuracy must not drop                                                                                                                                                                                                                                      | Whole wardrobe                                                                                                                   | Regression       | eval                                 | existing tool                     | Hand labels disagreeing with the new rules                                      |
| 7   | Outfit check: `types.json` and `outfits.json` rebuilt from the cloud after case 5; 8 photos × 2 runs (with and without rules, 16 calls each) with the new prompt; ≥ 30 of 32 confirmed pieces get their item's type                                                                                                                        | (OL: Saved outfits still match)                                                                                                  | Regression       | real Claude (32 Opus calls)          | existing script, new inputs       | Longer text missing small worn items                                            |
| 8   | `test_read_rules_missing_file_names_it`                                                                                                                                                                                                                                                                                                    | Rules file missing                                                                                                               | Failure          | unit (py)                            | existing                          | Tagging silently without rules                                                  |
| 9   | Wardrobe page in the live app (checked by the user; the verify copy is frozen at 2026-12-14): tabs Raincoat, Dress shoes, no Hoodie; the zip-ups under Jacket                                                                                                                                                                              | (user-visible result of the renames)                                                                                             | E2E              | in-app                               | new                               | Tabs come from folders: a missed folder or row shows an old tab                 |
| 10  | Live outfit photo with a raincoat or dress shoes                                                                                                                                                                                                                                                                                           | (OL: worn pieces get their type)                                                                                                 | E2E              | manual, after deploy                 | new                               | The deployed app still using the old text                                       |

**Left out**

- A unit test per scenario (Long raincoat, Knit beanie, …): only a real model can show Claude's choice; case 5 names
  those photos.
- A second real re-tag: the experiments already ran the same text twice (204/204 × 2); case 5 is the third run.
- e2e fixture changes: no e2e file names `rainjacket`, `hoodie` or `leather_shoes` (checked with `git grep`).

**SPEC GAP**

- The renames (`raincoat`, `dress_shoes`, no `hoodie`) are data, not behaviour: the spec names no classes on purpose.
  Case 9 checks them in the app. No scenario added.
