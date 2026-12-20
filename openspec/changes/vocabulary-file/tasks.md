# Tasks: taxonomy file

## 1. Snapshot, then the file and Python

- [x] 1.1 Save the current prompts as test fixtures, before anything changes (cases 3, 4)
  - Files: `closet-agent/pipeline/tests/fixtures/tagger_prompt.txt` (tagger `PROMPT` + `json.dumps(TOOL)`),
    `closet-agent/web/tests/fixtures/outfit_prompt.txt` (outfit prompt text built from today's taxonomy + the colour
    enum)
  - Check first that today's taxonomy from the database (cloud `folder_*`) equals the one from the Mac folders, so one
    file can reproduce both prompts
- [x] 1.2 `taxonomy.json` and `vocab.py` read it (cases 1, 2, 3)
  - Files: `closet-agent/web/src/lib/taxonomy.json` (new), `closet-agent/pipeline/vocab.py`,
    `closet-agent/pipeline/tests/test_vocab.py`, `closet-agent/pipeline/tests/test_tagger.py`
  - Interfaces (produce): file `{ "categories": {cat: [sub, …]}, "colors": {name: covers}, "patterns": {name: meaning} }`;
    `vocab.TAXONOMY`, `CATEGORIES`, `SUBCATEGORIES`, `COLOR_FAMILIES`, `COLORS`, `PATTERNS`, `PATTERN_TEXT` keep their
    names and types
  - Failing tests first: `test_taxonomy_file_shape`; `test_vocab_comes_from_the_file`;
    `test_tagger_prompt_unchanged` (equals the fixture)
  - Code: load the file; remove `read_taxonomy` and the constants; the tagger keeps sorting categories alphabetically
    if its text did before

## 2. Import

- [x] 2.1 Warn about folders the file doesn't list (cases 5, 6)
  - Files: `closet-agent/pipeline/import_wardrobe.py`, `closet-agent/pipeline/tests/test_import_wardrobe.py`
  - Failing test first: `test_unlisted_folder_is_skipped_with_a_warning` (TAXONOMY `{"shoes": ["shoes"]}`, photos
    in `wardrobe/upper_body/vest/` → 0 uploads, 0 tag calls, output contains `upper_body/vest` and `2 photos`)
  - Code: after walking the listed folders, scan `wardrobe/` for other folders with photos and warn

## 3. Web app

- [x] 3.1 `lib/vocab.ts` replaces the database taxonomy and the colour list (cases 1, 4, 7, 8, 9, 10, 11)
  - Files: `closet-agent/web/src/lib/vocab.ts` (new), `web/src/lib/wardrobe.ts`, `web/src/lib/llm/outfit.ts`,
    `web/src/lib/db/items.ts` (`listFolders` removed), callers of `taxonomy()`, `web/tests/wardrobe.test.ts`, a new
    `web/tests/taxonomy.test.ts`
  - Interfaces (produce): `taxonomy(): Taxonomy` from the file (sync is fine; keep `async` only if callers need it),
    `COLOR_FAMILIES: string[]` from the file
  - Failing tests first: file shape (TS); `taxonomy()` order = file order; reordered data → Shoes group before Dress;
    subcategory with no items → no group; colour enum = file colours; outfit prompt equals the fixture
  - Code: remove `taxonomyFrom`, `CATEGORY_ORDER`, the colour array
- [x] 3.2 E2E with the taxonomy from the file (case 12). The seed needed no change; the e2e run found that a listed category whose items all had unlisted subcategories moved to the last tab: `groupItems` now places categories by the taxonomy (unit test added)
  - Files: `closet-agent/web/e2e/seed.mts`, e2e specs if a test relied on folders defining the taxonomy
  - Run `npm run test:e2e`

## 4. Checks with real data

- [x] 4.1 `npm run eval` (saved answers, free): same numbers as before; real import: no new photos, no warnings
- [ ] 4.2 After the deploy, with the user: Wardrobe tabs and tiles look as before on the phone
