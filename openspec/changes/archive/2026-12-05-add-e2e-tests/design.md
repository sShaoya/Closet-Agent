# Design

## Context

- Today the menu is checked only by the verify skill: `verify.sh launch` copies `database/`, runs
  `next build` + `next start` on :3123 with `CLOSET_DATA_DIR` pointing at the copy, and Claude drives headless Chrome
  through a recipe in `.claude/skills/verify-closet-agent/features/`.
- `@playwright/test` 1.65 is installed but there are no test files. Node 26 (in `../.tools/node`) runs `.ts` files
  directly.
- The app reads all data through `CLOSET_DATA_DIR` (`src/lib/paths.ts`). One thing does not: the photo cache,
  `web/.cache/photos/<item id>-<width>.webp` (`src/lib/photos.ts`), which is reused when it is newer than the
  original. A fake item #1 would write `1-480.webp`, and the dev server would then show it for the real item #1.
- `tests/helpers/tempData.ts` already builds a throwaway `closet.db` from the schema in `pipeline/db.py` for unit
  tests.
- 0 Claude API calls: the menu and the pages it opens (Chat empty view, Wardrobe, Stats, Calendar) don't call Claude.

## Goals / Non-Goals

**Goals:**

- One command, `npm run test:e2e`, that seeds fake data, builds and starts the app on it, runs the menu tests in
  the installed Chrome, and stops everything. Later changes add test files for other pages to the same setup.
- Fixed data, so the same code gives the same result every run.
- On failure, enough evidence to debug without rerunning (screenshot + trace).

**Non-Goals:**

- Mocking server code or API routes: the tests hit the real built app.
- Running in parallel with a verify-skill run (both use `web/.next`; see Risks).
- Covering every edge case: one test per `app-navigation` scenario.

## Decisions

### 1. Playwright starts the app itself (`webServer`)

`playwright.config.ts` has a `webServer` whose command is: seed the fake data → `next build` → `next start -p 3124`.
Its `env` sets `CLOSET_DATA_DIR=../.e2e/data` and `CLOSET_CACHE_DIR=../.e2e/cache`, so the build and the server
both see only fake data. Playwright waits for the URL, runs the tests, then stops the server.

- Port 3124: not the dev server (3000) or the verify skill (3123). `reuseExistingServer: false`, so a busy port
  fails with a clear message instead of testing the wrong server.
- _Alternative:_ reuse `verify.sh launch`. Rejected: it copies real data, and it is built for a step-by-step driver,
  not a test runner.
- _Alternative:_ seed in Playwright's `globalSetup`. Rejected: the seed must exist before `next build`, and chaining
  it in the `webServer` command makes that order obvious.

### 2. Fake data built fresh every run (`e2e/seed.mts`)

`node e2e/seed.mts` deletes and recreates `closet-agent/.e2e/data/`: `closet.db` from the `pipeline/db.py` schema
(same approach as `tests/helpers/tempData.ts`), small solid-color PNGs made with `sharp` (already a dependency) for
every item, and an empty `outfits/`.

For the menu, the data only has to let each page render: a few items in different categories (so Wardrobe and
Stats show content) and no outfits. The menu tests wait for a text unique to each page (`Upper body`, `Least worn`,
`logged`) to know the page has loaded, the same signals the recipe uses.

When the Wardrobe, Stats and Calendar tests come, they will need more data (outfits, exact counts). Those changes
will add it, plus a shared `e2e/fixture.ts` so tests and seed agree on the numbers. Not needed now.
- The SQL for seeding lives in `e2e/`, like `tests/helpers/`. It is test setup, not app code, so it does not go in
  `src/lib/db/`.
- _Alternative:_ a committed fixture `.db` + images. Rejected: binary files in git, and dates would go stale.

### 3. Photo cache folder from an environment variable

`src/lib/photos.ts`: `CACHE_DIR = process.env.CLOSET_CACHE_DIR ?? path.join(process.cwd(), ".cache", "photos")`.
The default is unchanged, so the dev server and the verify skill behave exactly as before. This is the only file
under `web/src/lib/` that changes. No SQL, LLM calls or prompts change.

- _Alternative:_ fake items with very high IDs, so their names can't clash. Rejected: it still writes into the real
  cache folder, and it depends on the real data never reaching those IDs.

### 4. Test layout and style

```
web/
  playwright.config.ts
  e2e/
    seed.ts                # builds closet-agent/.e2e/data
    navigation.spec.ts     # one test per app-navigation scenario
```

- One `test()` per spec scenario, named after it (`"Navigate from the drawer"`), so a failure points to the spec.
- Find elements the way a user does: `getByRole(name)` with the stable names the recipes already use
  (`Open menu`, `Close menu`). No CSS class selectors, except where the spec is about a
  visual state (the highlighted link), which is checked through its class (`bg-neutral-900`). The app has no `aria-current`; adding it would change app code, so it is out of scope here.
- Desktop (1280×900) by default; phone tests use `test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })`.
- Browser: `channel: "chrome"` (installed Google Chrome), headless. No `npx playwright install`.
- Evidence: `trace: "retain-on-failure"`, `screenshot: "only-on-failure"`, output under `closet-agent/.e2e/results/`,
  HTML report in `closet-agent/.e2e/report/` (never auto-opened). `closet-agent/.e2e/` is git-ignored.
- Vitest only collects `tests/**/*.test.ts`, so it won't pick up `e2e/*.spec.ts`. ESLint, Prettier and `tsc` do
  cover `e2e/`.

## Risks / Trade-offs

- [A run takes 1–2 minutes because of `next build`] → It's meant for before a commit, not every save. AGENTS.md says
  so.
- [Both this and `verify.sh launch` build into `web/.next`] → Run one at a time. If you run the verify skill after
  e2e, its `launch` rebuilds anyway, and its `doctor` catches a `.next` rebuilt mid-run.
- [The drawer's slide animation can make a check run too early] → Use Playwright's auto-waiting assertions
  (`toBeHidden`, `toHaveURL`), not fixed sleeps.
- [The test and the verify recipe cover the menu twice] → Accepted for now. The recipe stays for visual review.
  `features/README.md` notes that the menu also has an automated test.

## Migration Plan

Nothing to migrate. To roll back, delete `e2e/`, `playwright.config.ts` and the npm script. The `photos.ts` change
is safe to keep, because its default is unchanged.
