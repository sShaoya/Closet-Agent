# Test plan: taxonomy file

## For you (approve this part)

| What must not go wrong                                         | What would happen                                      | How it's checked                                                                        | Cases |
| -------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------- | ----- |
| A prompt changes by accident (order, spacing, a missing value) | Claude's answers shift; tag accuracy changes unnoticed | The prompt texts are saved before the change and compared after, character by character | 3, 4  |
| The taxonomy is still defined somewhere else                   | The lists drift apart again                            | Python and web values come from the file; old definitions removed (tests import them)   | 2, 8  |
| A new folder is silently ignored                               | Photos never reach the app, and you don't know why     | Import test: unlisted folder → warning with folder and count, no Claude call            | 5     |
| Items disappear from the Wardrobe                              | Looks like data loss                                   | Tests: item with an unlisted category or subcategory still grouped, at the end          | 9, 10 |
| The tab order changes                                          | The app looks different                                | Test: tabs follow the file; e2e Wardrobe tests unchanged                                | 7, 12 |
| The file is broken                                             | Every script and the app fail                          | Test loads it and checks its shape, in Python and in the web app                        | 1     |

**Not tested, and why**

- Tag accuracy: no prompt changes (cases 3, 4), so `npm run eval` uses its saved answers and must show the same
  numbers; no Claude calls.

**Manual checks**

- [ ] `npm run eval`: same accuracy as before (free, saved answers).
- [ ] Real import run: no new photos, no warnings (every folder is listed).
- [ ] After the deploy: Wardrobe tabs and tiles look as before on the phone.

## For the builder

| #   | Test case                                                                                                                                         | Requirement                       | Scenario                        | Technique   | Level                | Existing / new                         | Why it's needed                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------- | ----------- | -------------------- | -------------------------------------- | ----------------------------------------- |
| 1   | `taxonomy.json` shape: every category has ≥ 1 subcategory, a flat one lists only itself; colours and patterns non-empty with text (Python and TS) | One taxonomy file                 | —                               | Boundary    | unit                 | new                                    | A typo breaks everything at start         |
| 2   | `vocab.TAXONOMY`, `COLORS`, `COLOR_FAMILIES`, `PATTERNS`, `PATTERN_TEXT` equal the file's content; `read_taxonomy` gone                           | One taxonomy file                 | A colour added once             | Equivalence | unit                 | new (replaces `test_read_taxonomy_…`)  | Python still reading folders or constants |
| 3   | Tagger prompt and tool schema text equal the snapshot taken before the change                                                                     | One taxonomy file                 | Prompts unchanged by the move   | Equivalence | unit                 | new                                    | Silent prompt drift                       |
| 4   | Outfit-photo prompt text and colour enum equal the snapshot taken before the change                                                               | One taxonomy file                 | Prompts unchanged by the move   | Equivalence | unit                 | new                                    | Silent prompt drift (web side)            |
| 5   | Import: photos in a folder the file doesn't list → 0 uploads, 0 tag calls, warning names `cat/sub` and the count                                  | Items come from the photo folders | Folder not in the taxonomy file | Failure     | integration (PGlite) | new                                    | Photos silently ignored                   |
| 6   | Import: a listed folder is imported (existing import tests, with a test taxonomy)                                                                 | Items come from the photo folders | New subcategory folder          | Equivalence | integration (PGlite) | existing (adapted)                     | Regression                                |
| 7   | `taxonomy()` returns the file's order; a reordered taxonomy puts Shoes before Dress in `groupItems`                                               | Browse by category                | Reordered file                  | Equivalence | unit                 | new (replaces `taxonomyFrom` tests)    | Tab order still hard-coded                |
| 8   | Web colour list = the file's colours; the outfit tool schema enum uses it                                                                         | One taxonomy file                 | A colour added once             | Equivalence | unit                 | new                                    | Colours written twice                     |
| 9   | Item tagged with a category the file doesn't list is grouped after the listed ones                                                                | Browse by category                | —                               | Boundary    | unit                 | existing (`groupItems` "unknown last") | Items vanish                              |
| 10  | A subcategory in the file with no items gets no group (no tile)                                                                                   | Items come from the photo folders | Folder with no imported items   | Boundary    | unit                 | new                                    | Empty tiles                               |
| 11  | `isFlatCategory`: dress is flat from the file; accessories with one tagged subcategory still not flat                                             | Subcategory tiles with counts     | Category without subcategories  | Equivalence | unit                 | existing (adapted)                     | Tiles vs list switch wrongly              |
| 12  | E2E Wardrobe, Stats, outfit-logging pass with the taxonomy from the file                                                                          | Browse by category                | Open the Wardrobe               | Equivalence | E2E                  | existing (seed adapted)                | Pages break with the real file            |

**Left out**

- A test that searches the code for other colour lists: cases 2 and 8 import the only definitions, and removed
  constants fail the typecheck or imports.

**SPEC GAPs**

- None.
