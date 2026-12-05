<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md

Instructions for AI coding agents working in this repo. Read this before making changes.

## Project overview

Closet Agent: a chat-based wardrobe assistant.

- User uploads an OOTD photo → agent identifies wardrobe items → user confirms/edits → agent makes a collage and saves the OOTD.
- Wardrobe page: items by category/subcategory, with times worn and last worn.
- Stats page: most/least worn items (week/month/year).
- Calendar page: a month of logged outfits; tap a day to see its collages in a modal.

## Tech stack

- Frontend: Next.js (App Router), TypeScript, React
- Data: SQLite for now (Supabase later); Python scripts for data processing only
- Testing: Vitest (unit), pytest (Python), Playwright test files (automated e2e), Playwright driving the installed
  Google Chrome (in-app verification)
- Deployment (later): Vercel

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

Run `npm run lint && npm run typecheck && npm test` after every change. Do not report a task as done until all three pass.

## Project structure

See ../../docs/ARCHITECTURE.md for how the parts fit together (components, flows, data, decisions).

```
web/src/app/              # routes and pages
web/src/components/       # UI components
web/src/lib/              # business logic, file storage, LLM calls
web/src/lib/db/           # all SQL lives here
web/src/lib/llm/          # all Claude API calls
web/src/lib/llm/prompts/  # prompts
web/src/lib/types.ts      # shared types
web/tests/                # unit tests (Vitest)
web/e2e/                  # e2e tests (Playwright) + seed.mts (fake data)
.e2e/                     # e2e runs: fake data, photo cache, build log, failure screenshots/traces (git-ignored)
.verify/                  # in-app verification runs: evidence + logs (git-ignored)
pipeline/                 # Python data-processing scripts (tagging, import, labeling)
pipeline/tests/           # Python tests (pytest)
pipeline/evaluate.py      # LLM evaluation: scores tagging against pipeline/manual_labels.json
database/                 # real data: wardrobe photos, closet.db, outfits/ (tests use a temp copy, never this)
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
- Python: `snake_case` for files, functions, and variables

### TypeScript

- No `any`. Use `unknown` and narrow it if the type is truly unknown.
- Define shared types in `src/lib/types.ts`.

### Data and database

- All SQL goes in `src/lib/db/`. Components never query the DB directly.
- Use parameterized queries only; never build SQL with string concatenation.
- Schema changes go in a new migration file; never edit an existing migration. (No migrations yet: the current
  schema is `SCHEMA` in `pipeline/db.py`, which tests also read.)

### LLM calls

- All LLM calls go through `src/lib/llm/`. Never call the API directly from a component.
- Keep prompts in their own files under `src/lib/llm/prompts/`, not inline.
- Validate LLM output against a schema before using it; handle malformed responses gracefully.
- Never log or commit API keys. Read them from environment variables.

## Testing

- Every new function in `src/lib/` gets a unit test.
- Bug fixes include a test that fails before the fix and passes after.
- Do not delete or weaken existing tests to make them pass.
- Any change a user can see (pages, chat, outfit photo flow, calendar, menu) is also verified in the running app with
  Playwright, using the `verify-closet-agent` skill (`.claude/skills/verify-closet-agent/`): launch an isolated run,
  `doctor`, follow the feature's recipe in `features/`, capture screenshots + ARIA snapshots, `cleanup`. Report
  what was driven and where the evidence is. Update the feature recipe when names or flows change.
- Verification never runs against the dev server on :3000 or the real `database/`; it uses its own copy.
- Automated e2e tests (`npm run test:e2e`) cover the menu (`app-navigation`), one test per spec scenario. They run on
  fake data built by `e2e/seed.mts` (never `database/`), on their own build at :3124, in the installed Chrome. Run
  them before committing a change to the menu, or to a page or layout it shows. Don't run them at the same time as a
  `verify.sh` run: both build into `web/.next`. On failure, the screenshot and trace are in `../.e2e/results/`
  (`npx playwright show-trace <trace.zip>`).
- Chat and outfit-photo journeys call the real Claude API (costs money): run them when those features change,
  not as a routine check.

## Evals

- When changing a prompt or the tagging / item-matching logic, run the evals:
  ```bash
  npm run eval
  ```
- Compare results against the hand-labeled set in `pipeline/manual_labels.json`. Report the accuracy before and after the change.
- Do not edit the hand-labeled data to improve scores.

## Workflow

- Make small, focused changes. One task per change.
- Before writing code for a non-trivial task, briefly state your plan.
- Do not add new dependencies without asking first.
- Do not modify files outside the scope of the task.
- If requirements are unclear, ask instead of guessing.

## Don't

- Don't touch `.env` files or commit secrets.
- Don't run destructive DB commands (`DROP`, `DELETE` without `WHERE`) without asking.
- Don't disable lint rules or type checks to make errors go away.
