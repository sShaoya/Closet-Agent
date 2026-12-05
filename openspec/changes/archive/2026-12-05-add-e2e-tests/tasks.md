# Tasks

Run from `closet-agent/web/` with `export PATH=$PWD/../.tools/node/bin:$PATH`. "Checks pass" means
`npm run lint && npm run typecheck && npm test` all pass.

## 1. Keep fake photos out of the real cache

- [x] 1.1 In `src/lib/photos.ts`, read the cache folder from `CLOSET_CACHE_DIR`, with the current folder as default.
      Add a unit test in `tests/photos.test.ts`: with the variable set, `resizedPhoto` writes its WebP into that
      folder and not into `web/.cache/photos`. Checks pass.

## 2. Fake data

- [x] 2.1 Add `e2e/seed.mts`, which rebuilds `closet-agent/.e2e/data/` with the `pipeline/db.py` schema, a few items
      in different categories, a small PNG per item made with `sharp`, and no outfits. Add `.e2e/` to
      `closet-agent/.gitignore`. Verify: `node e2e/seed.mts` twice in a row prints the same item count, and
      `database/closet.db`'s modified time is unchanged. Checks pass.

## 3. Runner + menu tests

- [x] 3.1 Add `playwright.config.ts` (design §1 and §4: `webServer` seed → build → start on :3124 with
      `CLOSET_DATA_DIR` and `CLOSET_CACHE_DIR`, installed Chrome, traces and screenshots on failure, output under
      `closet-agent/.e2e/`) and the npm script `test:e2e`. Verify: with a placeholder test that only opens `/`,
      `npm run test:e2e` passes, nothing listens on :3124 afterwards, and `web/.cache/photos` has no new files.
      Checks pass.
- [x] 3.2 Replace the placeholder with `e2e/navigation.spec.ts`, the 6 approved test cases:
      T1 highlight on `/stats` (only Stats, not Chat), T2 highlight on `/` (only Chat), T3 desktop click to Wardrobe
      (URL, sidebar visible, highlight moves, ☰/✕ hidden), T4 phone closed state + title, then ☰ opens (dimmed layer,
      4 links, Stats highlighted), T5 phone choose Calendar (URL, closed, title "Calendar"), T6 phone close by
      tapping outside and by ✕ (same URL). Verify: `npm run test:e2e` passes. Then temporarily break `isActive` (drop the
      `"/"` rule), see T1 fail with a screenshot in `.e2e/results/`, and undo the break.
      Checks pass.
- [x] 3.3 Document the command in `web/AGENTS.md` (Commands and Testing: what it covers, that it uses fake data, run
      it before committing a change to the menu) and note in `.claude/skills/verify-closet-agent/features/README.md`
      that the menu also has an automated test. Verify: the commands in AGENTS.md run as written.

## 4. Final check

- [x] 4.1 From a clean state (`rm -rf ../.e2e`), run `npm run test:e2e` twice in a row. Both runs pass with 6 tests,
      and each takes under 3 minutes. Confirm `database/closet.db` and `web/.cache/photos` are unchanged (modified
      times from before task 1.1). Record the result in the change summary.

No in-app verification task: no user-visible behavior changes. No `npm run eval`: no prompt or matching logic
changes.
