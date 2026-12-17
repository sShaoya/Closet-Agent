# Tasks

Python commands run from `closet-agent/pipeline/` with `../.venv/bin/python`; web commands from `closet-agent/web/`
after `export PATH=$PWD/../.tools/node/bin:$PATH`. Before ticking a task: `npm run lint && npm run typecheck && npm test`
and `npm run test:py`. Unit tests never call Claude (fake `tag_image` / `askJson`) and never touch the cloud (test
Postgres from `conftest.py`). Group 4 calls real Claude: say the number of calls before each run.

## 1. Shared rules file and the tagger

- [ ] 1.1 Rules file and `read_rules` (cases 1, 4)
  - Files: new `closet-agent/web/src/lib/subcategoryRules.json`; `closet-agent/pipeline/tagger.py`;
    `closet-agent/pipeline/tests/test_tagger.py`
  - Interfaces: produces `RULES_PATH: Path` (= `closet-agent/web/src/lib/subcategoryRules.json`) and
    `read_rules(path: Path = RULES_PATH) -> str` in `tagger.py`; the JSON is `{"rules": "<text>"}`
  - Failing tests first:
    - `test_read_rules_returns_the_text`: `tmp_path/"r.json"` with `{"rules": "a\nb"}` → `"a\nb"`
    - `test_read_rules_missing_file_names_it`: `read_rules(tmp_path/"nope.json")` raises `SystemExit` whose message
      contains `"nope.json"`
    - `test_shared_rules_cover_every_group`: `read_rules()` contains `"UPPER BODY"`, `"LOWER BODY"`, `"SHOES"`,
      `"fleece"`, `"shorts"`, `"sandal"`
  - Code: the JSON's `rules` value is the text of `experiments.md` "Rules v3", word for word (starting at "Choose the
    subcategory by these rules:"). `read_rules` turns a missing or unreadable file into `SystemExit` naming the path.

- [ ] 1.2 Tagging prompt includes the rules (case 2)
  - Files: `closet-agent/pipeline/tagger.py`; `closet-agent/pipeline/tests/test_tagger.py`
  - Interfaces: consumes `read_rules` (1.1); `PROMPT: str` keeps its name (used by `tag_image`)
  - Failing test first: `test_prompt_ends_with_the_shared_rules`: `PROMPT.endswith(read_rules())` and
    `PROMPT.startswith("This is a product photo of one clothing item")`
  - Code: `PROMPT` = today's two sentences + `"\n\n"` + `read_rules()`.

## 2. Outfit-photo prompt

- [ ] 2.1 `analyzeOutfitPrompt` includes the same rules (case 3)
  - Files: `closet-agent/web/src/lib/llm/prompts/outfit.ts`; `closet-agent/web/tests/llm-outfit.test.ts`
  - Interfaces: `analyzeOutfitPrompt(types: string[]): string` unchanged; imports `{ rules }` from
    `@/lib/subcategoryRules.json`
  - Failing test first: `"analyze prompt adds the shared subcategory rules after the types"`: the prompt for
    `["upper_body/fleece", "upper_body/sweater"]` contains `rules` (from the JSON) word for word, and
    `indexOf(rules) > indexOf("(upper_body/fleece, upper_body/sweater)")`
  - Code: after the sentence that lists the types, add `"Choose the type by these rules:"` and the rules text. The
    existing test "analyze prompt lists the wardrobe types" still passes.

## 3. Re-tag existing items in place

- [ ] 3.1 `db.update_item_tags` (case 5)
  - Files: `closet-agent/pipeline/db.py`; `closet-agent/pipeline/tests/test_db.py`
  - Interfaces: produces `update_item_tags(conn, item_id: int, tags: dict) -> None` (commits)
  - Failing test first: `test_update_item_tags_replaces_tags_only`: insert `wardrobe/shoes/a.png` (folder
    shoes/shoes, `TAGS`), update with `subcategory "boots"`, `item_type "chelsea boots"`; close; through a new
    `db.connect()`: same id, same `image_path`, same `folder_subcategory` `"shoes"`, `subcategory` `"boots"`,
    `item_type` `"chelsea boots"`
  - Code: one `UPDATE items SET category, subcategory, tags WHERE id`.

- [ ] 3.2 `import_wardrobe.py --retag` (cases 6, 7, 8)
  - Files: `closet-agent/pipeline/import_wardrobe.py`; `closet-agent/pipeline/tests/test_import_wardrobe.py`
  - Interfaces: consumes `db.list_items`, `db.update_item_tags`, `tag_image`; produces
    `retag_all(model: str) -> None` and the `--retag` flag
  - Failing tests first (fake `tag_image`, fake `upload` that records calls, test Postgres):
    - `test_retag_updates_every_item_and_keeps_outfits`: 2 items (`a.png`, `b.png`), an outfit linking `a.png`;
      fake tagger returns `item_type "new"`; after `retag_all("m")`, through a new connection: 2 items with the same
      ids and `item_type "new"`, the outfit still links `a.png`'s id, 2 tagger calls, 0 uploads
    - `test_retag_keeps_old_tags_when_claude_fails`: tagger raises `ValueError` for `a.png`; `a.png` keeps its old
      tags, `b.png` has the new ones, output contains `"a.png"` and the error
  - Code: for each item from `list_items`, tag `DATA_DIR / image_path`, then `update_item_tags`; on `TAG_ERRORS`,
    print and continue. Print the count and cost at the end, like `import_all`.

## 4. Real runs (Claude calls, real data)

- [ ] 4.1 Outfit-photo check before and after (case 11)
  - One-off script in the session scratchpad (not committed): for each saved outfit, load its photo, call
    `analyzeOutfit` with today's prompt and with the rules, and count confirmed pieces whose type equals their
    item's `category/subcategory`. Say the call count first (2 × number of saved outfits, `OOTD_MODEL`).
  - Done when: "with rules" ≥ "without rules"; numbers go in the final report.

- [ ] 4.2 Eval before and after (case 10)
  - Back up `pipeline/eval_runs/claude-haiku-5-5.json`; note the noise baseline from `experiments.md`; run
    `evaluate.py --refresh` (119 calls); compare subcategory, main colour and pattern with the baseline.
  - Done when: subcategory not lower; main colour and pattern within ±4 photos of the baseline.

- [ ] 4.3 Re-tag the cloud wardrobe (cases 9, 6 for real)
  - Back up the `items` table to `database/items-backup-<date>-retag.json`; note item and outfit-link counts;
    run `import_wardrobe.py --retag` (204 calls); then `import_wardrobe.py --report`.
  - Done when: same item and link counts; subcategory ≥ 203/204; fleece cardigan = fleece, denim shorts = shorts,
    backless clogs = sandal.

## 5. Verification

- [ ] 5.1 In the app (cases 12, 13)
  - Wardrobe page on the real data: the fleece cardigan under Fleece, clogs under Sandal, denim shorts under Shorts.
  - With the `verify-closet-agent` skill (local app, copy of the data): send an outfit photo with the fleece
    cardigan; its row says fleece and suggests the cardigan. Screenshots as evidence.

## Workflow follow-up

- The outfit-photo prompt reaches the phone app only after the next deploy (`closet-agent/DEPLOY.md`); ask first.
- Reviewer agent on the branch, then archive; colours and pattern continue in `improve-color-pattern-accuracy`.
