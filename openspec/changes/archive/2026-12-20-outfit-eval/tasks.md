# Tasks: outfit eval

## 1. All of Claude's rules in taxonomy.json

- [x] 1.1 Move the subcategory rules and the colour rule into `taxonomy.json` (cases 1–4)
  - Files: `web/src/lib/taxonomy.json`, `web/src/lib/vocab.ts`, `web/src/lib/llm/prompts/outfit.ts`,
    `pipeline/vocab.py`, `pipeline/tagger.py`, `pipeline/tests/test_tagger.py`, `pipeline/tests/test_vocab.py`,
    `web/tests/llm-outfit.test.ts`, `pipeline/tests/fixtures/tagger_schema_colors.txt` (new); delete
    `web/src/lib/subcategoryRules.json`
  - Interfaces: `taxonomy.json` gains `rules: { subcategories: string, colors: string }`; Python `vocab.RULES` (dict),
    `vocab.COLOR_RULE` read from it; `tagger.read_rules()` reads `rules.subcategories` (still stops with the file named
    if missing); web `vocab.ts` exports `SUBCATEGORY_RULES`, `COLOR_RULE`, `COLOR_SHADES` (family → shades)
  - Failing tests first: case 2 `test_tagger_schema_colour_text_unchanged` (save the current colour description to the
    fixture before moving), case 4 `test_rules_live_in_the_taxonomy_file` (pytest) and "rules come from taxonomy.json"
    (Vitest: no `subcategoryRules.json`, text equal to Python's); cases 1 and 3 already exist and must stay green
  - Code: copy the texts exactly; update `read_rules` callers and the "rules file missing" tests to the new location

## 2. Scoring

- [x] 2.1 `matchItem` also returns Claude's raw pick (case 17)
  - Files: `web/src/lib/llm/outfit.ts`, `web/tests/llm-outfit.test.ts`
  - Interfaces: `matchItem(...) → { item: Item | null; confidence?: string; picked: number | null }` (`picked` = the id
    Claude chose, also when confidence is low; null for "none")
  - Failing test first: fake `askJson` answering `{match: "41", confidence: "low"}` → `item` null, `picked` 41
- [x] 2.2 Score one photo: pair worn items with pieces, per-step checks (cases 11–15)
  - Files: `web/src/lib/outfitEval.ts` (new), `web/tests/outfitEval.test.ts` (new)
  - Interfaces: types `PhotoAnswer = { photo; pieces: { type; colors; lookalikes: number[]; picked: number | null;
confidence?: string }[]; tokens: { input; output }; seconds; error?: string }`, `WornItem = { id; category;
subcategory; colors }`; `scorePhoto(answer, worn: WornItem[]) → PhotoScore` with per item `{ id, step1Sub,
step1Color, inList, place, picked, missed }` and `extraPicks: number[]`
  - Failing tests first: cases 11, 12 (place 9), 13, 14, 15 with hand-made answers
- [x] 2.3 Report over a run: recall, precision, per step, confidence, cost, never-seen-in-dev (cases 16, 19, 20)
  - Files: `web/src/lib/outfitEval.ts`, `web/tests/outfitEval.test.ts`
  - Interfaces: `report(answers, labels, items, { model, devItemIds? }) → string[]` (counts next to every %);
    `PRICES` per model (USD per million tokens: Haiku 0.10 / 0.50, Opus 5.5 4.00 / 20.00)
  - Failing tests first: case 16 (low-confidence wrong picks counted under "low"), case 19 (items in no dev photo),
    case 20 (1,000,000 in + 100,000 out on Opus = $6.00 for one photo), failed photos counted

## 3. Snapshot and split

- [x] 3.1 Wardrobe snapshot (case 21)
  - Files: `pipeline/outfit_eval_snapshot.py` (new), `pipeline/tests/test_outfit_eval_snapshot.py` (new)
  - Interfaces: `snapshot(conn, download, out_dir) → {items, photos}`; writes `out_dir/items.json` (id, name,
    category, subcategory, tags) and `out_dir/wardrobe/<name>` (the cloud photo bytes); `cloud_storage.download(key)`
    (new, GET, read-only); CLI `python outfit_eval_snapshot.py` → `database/outfit_eval/wardrobe-snapshot/`
  - Failing test first: PGlite with 2 items + fake download → both files and both photos, read back from disk
- [x] 3.2 One-time balanced split (cases 6–8)
  - Files: `web/src/lib/outfitEval.ts` (`splitPhotos`), `web/scripts/outfit-eval-split.mts` (new),
    `web/tests/outfitEval.test.ts`
  - Interfaces: `splitPhotos(labels, itemsById, { seed, tries }) → Record<photo, "dev" | "test">`: photos whose
    `source` starts with "outfit " → dev; 1,000 seeded shuffles of the rest, keep the one with the smallest
    difference in subcategory counts; the script refuses if any label has `split`, else writes `split` into
    `database/outfit_eval/outfit_labels.json` (tmp file + rename)
  - Failing tests first: case 6 (fake labels, 3 app photos), case 7 (same seed → same result), case 8 (refuses;
    fresh read shows the file unchanged)

## 4. Eval run

- [x] 4.1 `npm run eval:outfit` (cases 9, 10, 18)
  - Files: `web/scripts/outfit-eval.mts` (new), `web/src/lib/outfitEval.ts` (`runPhoto`), `web/package.json`,
    `web/tests/outfitEval.test.ts`
  - Interfaces: `runPhoto(photoBuf, items, deps: { analyzeOutfit, matchItem }) → PhotoAnswer`; the script sets
    `OOTD_MODEL` from `--model` (default `claude-haiku-5-5`) before loading the LLM code, points `CLOSET_DATA_DIR`
    at the snapshot and `CLOSET_CACHE_DIR` at a temp folder, runs `--set dev|test`, saves
    `pipeline/eval_runs/outfit/<date>-<model>-<set>.json`, prints `report`; `--score <file>` only scores
  - Failing tests first: case 9 (fakes; temp data folder unchanged except the cache), case 10 (one fake throws →
    `error` set, others scored), case 18 (`--score` path with a throwing fake Claude still prints the report)
  - Also: `pipeline/eval_runs/outfit/` holds ids and file names only (no photos)

## 5. Measure, then the colour standard

- [x] 5.1 Snapshot, split and baseline (manual checks 1–3; case 22 "before")
  - Run `outfit_eval_snapshot.py` (0 Claude calls), the split, then `npm run eval:outfit -- --set dev` with Haiku
    (about 75 calls, about $0.10; say so before running). Save the report as the "before"
- [x] 5.2 The outfit step gets the tagger's colour standard (case 5)
  - Files: `web/src/lib/llm/prompts/outfit.ts`, `web/tests/llm-outfit.test.ts`, `web/tests/fixtures/outfit_prompt.txt`
  - Failing test first: case 5, the analyze prompt contains `COLOR_RULE` and every `family = shades` line, word for
    word as the tagger's text
  - Code: colours line becomes "colors = 1-2 colour families. {COLOR_RULE} Families: {shades}"; update the fixture
    on purpose
- [x] 5.3 Haiku dev run after; compare with 5.1 (case 22 "after", manual check 4)
  - About 75 calls, about $0.10. Every score side by side; if anything drops by more than one item, stop and tell
    the user before keeping the change
  - `npm run eval` (item tagging) unchanged: no item-tagging prompt changed
