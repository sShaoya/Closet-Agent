# Test plan: subcategory rules

## For you (approve this part)

| What must not go wrong                                         | What would happen                                     | How it's checked                                                                                              | Cases    |
| -------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------- |
| Re-tagging loses an item or its outfits                        | Items vanish from the Wardrobe or from saved outfits  | Fake-Claude test on a test database, read back through a new connection; counts checked after the real run    | 5, 6, 10 |
| The two prompts use different rules                            | Outfit pieces are looked for in the wrong subcategory | Unit tests: both prompts contain the shared file's text word for word                                         | 2, 3     |
| The rules make tagging worse in the real app                   | Clothes land in wrong subcategories                   | Real Claude: all 204 re-tagged, folder vs tag report; eval before/after                                       | 9, 10    |
| The rules hurt outfit photos (other prompt, maybe other model) | "Not found" for pieces that are in the wardrobe       | Real Claude: saved outfits analysed before and after; count pieces whose type equals their item's subcategory | 11       |
| Tagging runs without the rules file                            | Tags made by the old rules, without warning           | Unit test: missing file stops with an error naming it                                                         | 1        |
| One Claude failure stops the re-tag or clears tags             | Half the wardrobe with wrong or empty tags            | Fake-Claude test: one item fails, it keeps its old tags, the rest are re-tagged                               | 7        |

**Not tested, and why**

- Claude's choice for every single rule in unit tests: only a real model can show it; the eval runs (9, 10) do.
- New clothes that no rule covers: they can't be tested before they exist; the next import's report shows them.

**Manual checks**

- [x] Wardrobe page (real app, after the re-tag): the striped fleece cardigan is under Fleece, backless clogs under
      Sandal, denim shorts under Shorts (case 12)
- [ ] Send a photo of yourself wearing the fleece cardigan: its row says fleece and suggests the cardigan (case 13).
      After the deploy (moved to Workflow follow-up in tasks.md).

## For the builder

Specs: `specs/wardrobe-catalog` (WC) and `specs/outfit-logging` (OL). Existing tests: `pipeline/tests/test_tagger.py`
(clean_tags, load_image_b64), `pipeline/tests/test_import_wardrobe.py` (upload failure, retry),
`web/tests/llm-outfit.test.ts` ("analyze prompt lists the wardrobe types"), `web/tests/ootd.test.ts` (1 + N calls).

| #   | Test case                                                                                                                                                                                                     | Requirement                       | Scenario                                             | Technique              | Level                                    | Existing / new                        | Why it's needed                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------- | ---------------------- | ---------------------------------------- | ------------------------------------- | ---------------------------------------------------------------- |
| 1   | Reading the rules: a JSON file `{"rules": "a\nb"}` → `"a\nb"`; missing file → error whose message has the path                                                                                                | WC: written rules                 | Rules file missing                                   | Failure                | unit (py)                                | new                                   | Tagging silently without rules                                   |
| 2   | `tagger.PROMPT` ends with the text in `web/src/lib/subcategoryRules.json`; the old base sentence is still there                                                                                               | WC: written rules; OL: same rules | Same rules on both sides                             | Equivalence            | unit (py)                                | new                                   | Rules not reaching the tagger, or the base prompt lost           |
| 3   | `analyzeOutfitPrompt(types)` contains the JSON's rules text word for word, after the types list                                                                                                               | OL: same rules                    | Same rules on both sides                             | Equivalence            | unit (ts)                                | new (next to the existing types test) | Outfit prompt drifting from the tagger                           |
| 4   | The JSON's rules mention every rule group (upper body, lower body, shoes) and are not empty                                                                                                                   | WC: written rules                 | Fleece cardigan; Denim shorts; Backless clogs        | Equivalence            | unit (py)                                | new                                   | An emptied or truncated file passing tests 2-3                   |
| 5   | `db.update_item_tags(conn, id, tags)`: category, subcategory and tags replaced; id, image_path, folder_* unchanged; read back through a new connection                                                        | WC: tagged again in place         | Re-tag after a prompt change                         | Equivalence            | integration (test Postgres)              | new                                   | Update that isn't committed, or that touches the photo or folder |
| 6   | Re-tag run with fake Claude on 2 items, one in a saved outfit: both have the new tags, item and outfit-link counts unchanged, the outfit still lists its item, no uploads; read back through a new connection | WC: tagged again in place         | Re-tag after a prompt change; Item in a saved outfit | State transition       | integration                              | new                                   | Re-tag that deletes and re-inserts (new id) and breaks outfits   |
| 7   | Re-tag with fake Claude failing on the first of 2 items: first keeps old tags, error printed, second re-tagged                                                                                                | WC: tagged again in place         | Tagging one photo fails                              | Failure                | integration                              | new                                   | One failure stopping the run or blanking tags                    |
| 8   | Re-tag call count: N items → N tagger calls                                                                                                                                                                   | WC: tagged again in place         | Re-tag after a prompt change                         | Boundary (0 / 2 items) | integration                              | new (part of 6)                       | Paying twice, or skipping items                                  |
| 9   | Real Claude, after the re-tag: `import_wardrobe.py --report` subcategory ≥ 203/204; the fleece cardigan, denim shorts and clogs are right                                                                     | WC: written rules                 | Fleece cardigan; Denim shorts; Backless clogs        | Eval                   | manual run (204 calls)                   | new                                   | The shipped prompt not matching the experiment                   |
| 10  | Real Claude: `npm run eval` before (cached) and after `evaluate.py --refresh`; subcategory not lower, colours/pattern within noise (±4 photos)                                                                | WC: written rules                 | Fleece cardigan                                      | Eval                   | manual run (119 calls)                   | existing tool                         | Side effects on colours and pattern                              |
| 11  | Real Claude: each saved outfit photo analysed with and without the rules; count confirmed pieces whose type = their item's subcategory                                                                        | OL: rules                         | Saved outfits still match                            | Eval                   | one-off script (2 × saved outfits calls) | new                                   | Rules that help tagging but hurt outfit photos                   |
| 12  | Wardrobe page shows the re-tagged subcategories                                                                                                                                                               | WC: written rules                 | Fleece cardigan                                      | Manual                 | real app                                 | new                                   | Re-tag ran but the page still groups by old tags                 |
| 13  | Outfit photo wearing the fleece cardigan → type `upper_body/fleece`, cardigan suggested                                                                                                                       | OL: rules                         | Fleece cardigan in an outfit photo                   | Manual                 | real app (1 + N calls)                   | new                                   | The end-to-end goal of the outfit side                           |

**Considered and left out**

- Call count per outfit photo (1 + N): `ootd.test.ts` "makes 1 + N Claude calls" already covers it; the prompt text
  doesn't change the number of calls.
- Re-running a stopped re-tag: same path as case 6 (each item updated and committed on its own).
- An e2e test of the Wardrobe page: grouping by subcategory is already tested; only the data changes (case 12).

**SPEC GAPs**

- None found. Case 4 checks the file's shape, which the spec implies ("the rules text") but doesn't spell out.
