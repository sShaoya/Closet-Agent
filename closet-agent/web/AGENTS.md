<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md — the Next.js app

Rules for code under `closet-agent/web/`. Repo-wide rules (safety, workflow, which checks to run, evals, Python)
are in the root `AGENTS.md`; follow both.

## What's here

The UI (Chat, Wardrobe, Stats, Calendar pages), the API routes, and every runtime Claude call.

## Tech stack

- Next.js (App Router), TypeScript, React; Postgres: Supabase in the cloud, PGlite locally (`lib/db/connection.ts`);
  photos: Supabase Storage in the cloud, `../database/` locally (`lib/storage/`); deployed as a Docker image on Azure
  Container Apps (`../DEPLOY.md`). `CLOSET_CLOUD=1` (set only in the image) switches to the cloud and turns sign-in on
- Tests: Vitest (unit), Playwright test files (e2e), Playwright driving the installed Google Chrome (verify skill)

## Commands

Run from `web/`. Node is installed locally in `../.tools/node` (not on the system PATH): use `./dev.sh`, or
`export PATH=$PWD/../.tools/node/bin:$PATH` first.

```bash
./dev.sh           # start dev server (http://127.0.0.1:3000)
npm run lint       # lint
npm run typecheck  # tsc --noEmit
npm test           # unit tests (Vitest, web/tests/)
npm run test:e2e   # e2e tests (Playwright, web/e2e/): fake data, own build on :3124, ~10 s with a warm build cache
npm run test:py    # Python data-processing tests (pytest, pipeline/tests/)
npm run format     # Prettier
npm run eval       # tagging eval (pipeline/evaluate.py)
```

In-app verification (Playwright, from `web/`; see Testing below):

```bash
V=../../.claude/skills/verify-closet-agent/scripts/verify.sh  # path from web/
"$V" launch && "$V" doctor   # isolated build on :3123 with a copy of database/, headless Chrome
"$V" browser goto /wardrobe  # drive it (commands: SKILL.md)
"$V" cleanup                 # stop it; evidence stays in .verify/<run>/evidence/
```

## Structure

```
src/app/              # routes and pages
src/components/       # UI components
src/lib/              # business logic, file storage, LLM calls
src/lib/db/           # all SQL lives here
src/lib/llm/          # all Claude API calls
src/lib/llm/prompts/  # prompts
src/lib/types.ts      # shared types
tests/                # unit tests (Vitest); tests/helpers/ builds throwaway data folders
e2e/                  # e2e tests (Playwright) + seed.mts (fake data)
../.e2e/              # e2e runs: fake data, photo cache, build log, failure screenshots/traces (git-ignored)
../.verify/           # verify-skill runs: evidence + logs (git-ignored)
```

## Code rules

### Components

- Keep each component file at 200 lines or fewer. If it grows beyond that, split it.
- One component per file. File name matches the component name.
- Keep components presentational where possible; put logic in `lib/` or custom hooks.

### React

- Avoid `useEffect` at all.
- Prefer Server Components; add `"use client"` only when the component needs state, events, or browser APIs.
- Conditional rendering: use `cond && <X />` for an optional part, and a ternary only to swap two short pieces
  (a line or two each). When a component has two different layouts, return early (`if (message.role === "user") return <UserMessage … />;`)
  instead of wrapping both in one big `cond ? (…) : (…)`. Small layouts can stay in the same component (as in
  `UserMessage`); move a layout into its own component only when it's long (roughly 15+ lines of JSX) or reused.
- Use `useRef` only for the cases below. Anything shown on screen goes in state (`useState`), not a ref.
  - calling a DOM method: `inputRef.current?.click()` (opening a hidden file input, as in `ChatInput`), `inputRef.current?.focus()`
  - reading a file input's selected files
  - storing a mutable value that doesn't affect rendering

### Naming

- Components: `PascalCase` (`WardrobeGrid.tsx`)
- Hooks: `useCamelCase` (`useOotdCalendar.ts`)
- Functions and variables: `camelCase`
- Constants: `UPPER_SNAKE_CASE`
- Booleans: start with `is`, `has`, `should` (`isWorn`, `hasTags`)
- Database tables and columns: `snake_case` (`items`, `worn_on`)

### TypeScript

- No `any`. Use `unknown` and narrow it if the type is truly unknown.
- Define shared types in `src/lib/types.ts`.

### Data and database

- All SQL goes in `src/lib/db/`. Components never query the DB directly. (Test setup in `tests/helpers/` and
  `e2e/seed.mts` writes SQL too; that's test code, not app code.)
- Use parameterized queries only; never build SQL with string concatenation.
- Data paths come from `CLOSET_DATA_DIR` (`src/lib/paths.ts`) and the photo cache from `CLOSET_CACHE_DIR`
  (`src/lib/photos.ts`); tests point both at throwaway folders.

### LLM calls

- All LLM calls go through `src/lib/llm/`. Never call the API directly from a component.
- Keep prompts in their own files under `src/lib/llm/prompts/`, not inline.
- Validate LLM output against a schema before using it; handle malformed responses gracefully.
- Never log or commit API keys. Read them from environment variables.

## Testing

Which checks to run when is in the root `AGENTS.md` (Checks). Details for the app:

- **Unit tests** (`tests/`) run against a temporary data folder (`tests/helpers/tempData.ts`), never `database/`.
- **E2E tests** (`npm run test:e2e`) cover the menu (`app-navigation`), one test per spec scenario; add new ones to
  `e2e/` (the pre-commit hook picks them up). They run on fake
  data built by `e2e/seed.mts`, on their own build at :3124, in the installed Chrome. Don't run them at the same time
  as a `verify.sh` run: both build into `web/.next`. On failure, the screenshot and trace are in `../.e2e/results/`
  (`npx playwright show-trace <trace.zip>`).
- **In-app verification** uses the `verify-closet-agent` skill (`.claude/skills/verify-closet-agent/`): launch an
  isolated run, `doctor`, follow the feature's recipe in `features/`, capture screenshots + ARIA snapshots,
  `cleanup`. It never uses the dev server on :3000 or the real `database/`; it works on a copy. Report what was
  driven and where the evidence is. Update the feature recipe when names or flows change.
- Chat and outfit-photo journeys call the real Claude API (costs money): run them when those features change, not
  as a routine check.
