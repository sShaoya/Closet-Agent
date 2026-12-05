# AGENTS.md

Instructions for AI coding agents working anywhere in this repo. Rules for the Next.js app's code are in
`closet-agent/web/AGENTS.md`; read it before changing anything under `closet-agent/web/`.

## What this is

Closet Agent: a chat-based wardrobe assistant for one user. Send an outfit photo → the agent finds the pieces in the
wardrobe → the user confirms → it saves the outfit with a collage. Wardrobe, Stats and Calendar pages show the data.
How the parts fit together: `docs/ARCHITECTURE.md`.

```
closet-agent/web/        # Next.js app (UI, API routes, all Claude calls at runtime) — see its AGENTS.md
closet-agent/pipeline/   # Python scripts: import + tag photos, hand labels, evals
closet-agent/database/   # REAL data: wardrobe photos, closet.db, outfits/ (git-ignored)
closet-agent/.tools/     # local Node (not on the system PATH); closet-agent/.venv = Python
openspec/                # specs (openspec/specs/) and changes; config.yaml = how to write them
.claude/skills/          # verify-closet-agent: drive the app in Chrome on a copy of the data
docs/                    # architecture, baseline verification
```

## Safety

- `closet-agent/database/` is the user's real data and has no git history. Tests and verification use copies or
  fake data, never it. Before changing it on purpose, back up what you touch (`<file>.bak-YYYYMMDD`, git-ignored).
- Don't run destructive DB commands (`DROP`, `DELETE` without `WHERE`) without asking.
- Don't touch `.env` files or commit secrets. The API key is read from `closet-agent/.env`.
- Claude API calls cost money: chat, outfit photos, `pipeline/import_wardrobe.py`, re-tagging, and evals that
  refresh predictions. Say how many calls something will make before running it, and prefer designs that need few.

## Workflow

- New features and behavior changes go through OpenSpec: propose → apply → archive (`openspec/`).
- Make small, focused changes, one task at a time. Before writing code for a non-trivial task, state the plan.
- Do not modify files outside the scope of the task. Don't disable lint rules or type checks to make errors go away.
- Do not add new dependencies without asking first.
- If requirements are unclear, ask instead of guessing.

## Checks

In Claude Code, `.claude/settings.json` enforces part of this file (scripts in `.claude/hooks/`):

- **Formatting** after every edit: Prettier + ESLint `--fix` on JS/TS/CSS/JSON/Markdown, Ruff on Python. Lint
  errors it can't fix come back to you. Don't run formatters by hand.
- **Checks** before a turn ends: lint + typecheck + unit tests if `closet-agent/web/` has uncommitted changes,
  `test:py` if `closet-agent/pipeline/` does. A failure comes back to you to fix.
- **Blocked:** reading or editing `closet-agent/.env`; editing files in `closet-agent/database/` with file tools
  (shell commands are not blocked, so the Safety rules still apply).
- **Asks the user first:** `import_wardrobe.py`, `tagger.py`, `evaluate.py --refresh` (they call Claude).

Git, for everyone: `.githooks/pre-commit` runs `npm run test:e2e` when a commit stages files under
`web/src/app/`, `web/src/components/`, `web/e2e/`, `playwright.config.ts` or `package.json`, and stops the
commit if they fail or a verify run is up. Set it up once per clone: `git config core.hooksPath .githooks`.

Other agents: do these by hand (`npm run format` from `closet-agent/web/`, `ruff format`, and the table below).

Before calling a change done, run what applies (commands from `closet-agent/web/`, after
`export PATH=$PWD/../.tools/node/bin:$PATH`):

| You changed                                                                       | Run                                                                        |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| anything in `web/`                                                                | `npm run lint && npm run typecheck && npm test` — all three must pass      |
| `pipeline/`                                                                       | `npm run test:py`                                                          |
| pages, components or `e2e/` (UI)                                                  | `npm run test:e2e` — also runs by itself on `git commit` (pre-commit hook) |
| anything a user can see                                                           | the `verify-closet-agent` skill (see `web/AGENTS.md`, Testing)             |
| a prompt, the tag vocabulary (wardrobe folders), or tagging / item-matching logic | `npm run eval`, with accuracy before and after                             |

- Every new function in `web/src/lib/` gets a unit test. Bug fixes include a test that fails before the fix.
- Do not delete or weaken existing tests to make them pass.
- Report what you ran, what passed or failed, and where any evidence is.

## Evals

- `npm run eval` scores Claude's tags against the hand labels in `closet-agent/pipeline/manual_labels.json`, using
  cached predictions (free). Refreshing predictions re-tags every labeled photo (about 107 Claude calls).
- Do not edit the hand-labeled data to improve scores. If the user decides a label was wrong, say so in the commit
  and report how the score moved because of it.
- After moving photos between wardrobe folders, run `pipeline/sync_labels.py` (labels and eval cache follow the
  photo) and update the item's paths in `closet.db` too, or the next import adds a duplicate.

## Python (pipeline/)

- `snake_case` for files, functions and variables. Ruff config: `closet-agent/ruff.toml`.
- Tests in `pipeline/tests/` (pytest). The database schema is `SCHEMA` in `pipeline/db.py`; the web app's tests
  read it too. Schema changes go in a new migration; never edit an existing one (there are none yet).
