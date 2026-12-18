# Tasks: subcategory flow

## 1. Rules text

- [x] 1.1 Rewrite the rules check so it fails on the v3 text (test plan case 2)
  - Files: `closet-agent/pipeline/tests/test_tagger.py`
  - Interfaces: consumes `read_rules() -> str` (`tagger.py`) and `TAXONOMY: dict[str, list[str]]` (`vocab.py`)
  - Failing test first: `test_shared_rules_cover_every_group` asserts
    - the rules contain `"Step 0: choose the category"` and the tags `<upper_body>`, `</upper_body>`, `<lower_body>`,
      `</lower_body>`, `<shoes>`, `</shoes>`;
    - inside each tag, the set of names after `→` equals `set(TAXONOMY[category])` (for `upper_body`, `lower_body`,
      `shoes`).
  - Run `npm run test:py`: it fails on the v3 text (no tags; `rainjacket` and `leather_shoes` are not in `TAXONOMY`).
- [x] 1.2 Ship the measured text (cases 1, 2, 3, 4, 8)
  - Files: `closet-agent/web/src/lib/subcategoryRules.json`
  - Build `{"rules": ...}` with a one-off script from the change folder's `upper_final.txt`, `lower_v1.txt`,
    `shoes_v2.txt` and the step-0/tag wrapper used by `flowexp/runall3.py` (`body()`), so no hand copying.
  - Case 1: the script prints the new text and checks it equals `rules` from `runall3.py` word for word.
  - Run from `closet-agent/web`: `npm run lint && npm run typecheck && npm test && npm run test:py`: all pass,
    including case 2 now, and the existing cases 3, 4, 8 unchanged.

## 2. Real data and Claude checks

- [x] 2.1 Eval before: `npm run eval` (cached predictions, free); record subcategory accuracy in `experiments.md`.
- [x] 2.2 Re-tag the cloud (case 5; 204 Haiku calls)
  - Back up all items first: `closet-agent/database/items-backup-20261217-flow-retag.json`.
  - Run `python import_wardrobe.py --retag` from `closet-agent/pipeline`.
  - Report through a new connection: 204 items, same ids, same outfit-link count as before; folder subcategory equals
    tag subcategory for 204/204; list the named photos (Rains coat, ribbed tanks, 3 beanies, high-top, fleece cardigan,
    denim shorts, clogs). Write the numbers in `experiments.md`.
- [x] 2.3 Eval after (case 6; about 119 Haiku calls): back up the cache, `python evaluate.py --refresh`, then
      `npm run eval`; subcategory accuracy must not drop below 2.1. Record before/after in `experiments.md`.
- [x] 2.4 Outfit check (case 7; 32 Opus calls)
  - Rebuild scratchpad `outfitcheck/types.json` (folder types) and `outfits.json` (confirmed pieces with their items'
    current subcategories) from the cloud.
  - Run `check.test.ts` twice with the new prompt: at least 30 of 32 pieces get their item's type in each run. Record
    in `experiments.md`; a miss on a partly visible accessory goes to issue #20.

- [x] 2.5 Review fix: widen t-shirt and tighten shirts (tops that fell through to step 4); text questions 5/5; all
      204 photos × 2 with the shipped prompt: 204/204, 204/204 (`experiments.md` 13)

## 3. In-app check

- [x] 3.1 Wardrobe page (case 9): checked by the user in the live app on 2026-12-17 (Raincoat and Dress shoes tabs,
      no Hoodie tab, the two zip-ups under Jacket). The verify skill's data copy (`database/pglite/`) is frozen at the
      2026-12-14 cloud move (180 items, old folders), so it can't show cloud-only changes.

## Workflow follow-up

- Reviewer agent on the change; fix critical and important findings.
- Commit on `subcategory-flow`, merge to `main` and deploy when the user says so.
- After deploy: a live outfit photo with a raincoat or dress shoes (case 10); update issues #11 and #20.
- Archive the change; learning interview.
