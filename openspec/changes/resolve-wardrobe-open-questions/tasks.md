# Tasks

Run from `closet-agent/web/` with `export PATH=$PWD/../.tools/node/bin:$PATH`. "Checks pass" means
`npm run lint && npm run typecheck && npm test` all pass.

## 1. Count wording

- [x] 1.1 Add `itemCount(n)` to `src/lib/format.ts` ("1 item", otherwise "N items"). Unit test in
      `tests/format.test.ts` for 0, 1, 2 and 17. Checks pass.
- [x] 1.2 Use it for the tile count in `src/components/wardrobe/SubcategoryTiles.tsx`. Checks pass.

## 2. Grouping by tagged category

- [x] 2.1 Add a regression test (in `tests/db.test.ts`, temp data folder): an item whose folder is
      `upper_body/tops` but whose tagged subcategory is `blazer` comes out of `groupItems(listItems())` under
      `upper_body` › `blazer`, and there is no `tops` group for it. No code change expected; if the test fails, stop
      and report. Checks pass.

## 3. Spec clean-up

- [x] 3.1 Remove the "Open questions (not requirements)" section from `openspec/specs/wardrobe-browsing/spec.md`.
      Verify: `openspec validate --specs` passes.

## 4. In-app verification

- [x] 4.1 With the `verify-closet-agent` skill (`features/browse-wardrobe.md`, on a copy of the real data): open
      Lower body and check that the Jeans tile (one item in the real wardrobe) reads "1 item" and the other tiles read
      "N items"; open Upper body and check the Vest tile lists the 2 waistcoats. Capture a screenshot and ARIA snapshot
      under `evidence/browse-wardrobe/`, then `cleanup`. 0 Claude calls.

No `npm run eval`: no prompt or tagging/matching logic changes.
