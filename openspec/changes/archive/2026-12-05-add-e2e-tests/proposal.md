# Proposal

## Why

The menu is checked only by Claude following the verify skill's recipe. That needs Claude every time, and the recipe
went out of date without anyone noticing (`navigation.md` still listed 3 links). Stage 2 will change shared code, so
the menu needs a check that runs on its own, for free, and fails loudly. It is the first capability to get one and
sets the pattern for the others.

## What Changes

- Add an automated end-to-end test for the `app-navigation` capability with Playwright test files
  (`@playwright/test`, already installed): one test per spec scenario.
- Each run builds a small fake data set and starts its own app build on it. It never reads `database/` and never
  uses the dev server on :3000.
- New command: `npm run test:e2e`.
- The photo cache folder can be changed with an environment variable, so fake photos never land in the real cache.
  Default behavior is unchanged.
- AGENTS.md documents the command and when to run it.

No app behavior changes. 0 Claude API calls per run.

**Out of scope**

- Tests for Wardrobe, Stats and Calendar: later changes, reusing this setup.
- Chat and outfit-photo flows (they call Claude): they stay with the verify skill.
- CI or running on every push.
- Replacing or removing the verify skill and its recipes.
- Visual (screenshot-diff) testing.

## Capabilities

### New Capabilities

None. This is test tooling; no app behavior changes (`skip_specs: true`).

### Modified Capabilities

None.

## Impact

- New: `web/playwright.config.ts`, `web/e2e/` (seed + `navigation.spec.ts`), npm script `test:e2e`.
- Changed: `web/src/lib/photos.ts` (cache folder from an env var, same default), `.gitignore`, `web/AGENTS.md`.
- Uses the installed Google Chrome (no browser download). No new dependencies.
- A run builds the app (about 1–2 minutes), so it is for before a commit, not every save.
