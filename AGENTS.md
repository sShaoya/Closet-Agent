# AGENTS.md

Instructions for AI coding agents working anywhere in this repo. Rules for the Next.js app's code are in
`closet-agent/web/AGENTS.md`; read it before changing anything under `closet-agent/web/`.

## What this is

Closet Agent: a chat-based wardrobe assistant for one user. Send an outfit photo → the agent finds the pieces in the
wardrobe → the user confirms → it saves the outfit with a collage. Wardrobe, Stats and Calendar pages show the data.

```
closet-agent/web/        # Next.js app (UI, API routes, all Claude calls at runtime) — see its AGENTS.md
closet-agent/pipeline/   # Python scripts: import + tag photos, hand labels, evals
closet-agent/database/   # wardrobe/ (flat: photos, import input), closet.db (old, frozen), pglite/ (local copy), outfits/ (git-ignored)
                         # The cloud (Supabase) is the only live copy of the data: closet-agent/DEPLOY.md
closet-agent/.tools/     # local Node (not on the system PATH); closet-agent/.venv = Python
openspec/                # specs (openspec/specs/) and changes; config.yaml = how to write them
.claude/skills/          # verify: drive the app in a browser, on fake data or on a copy of the real data
```

## Safety

- `closet-agent/database/` is the user's real data and has no git history. Tests and verification use copies or
  fake data, never it. Before changing it on purpose, back up what you touch (`<file>.bak-YYYYMMDD`, git-ignored).
- Don't run destructive DB commands (`DROP`, `DELETE` without `WHERE`) without asking.
- Don't touch `.env` files or commit secrets. The API key is read from `closet-agent/.env`.
- Claude API calls cost money: chat, outfit photos, `pipeline/import_wardrobe.py`, re-tagging, and evals that
  refresh predictions. Say how many calls something will make before running it, and prefer designs that need few.

## Workflow

The main goal of this project is the user's learning (AI agent design, system architecture, building with AI);
finished features are how they learn. So: the user leads the parts in a change's learning focus, and the agent goes
fast on everything else. Success for a change = the user can answer its learning questions without looking.

- New features and behavior changes go through OpenSpec: propose → apply → archive (`openspec/`).
- Skip OpenSpec for changes that don't change what the app does: wording, styling, refactoring, adding tests, and bug
  fixes that restore the behavior a spec already describes. The Checks below still apply.
- Make small, focused changes, one task at a time. Before writing code for a non-trivial task, state the plan.
- Do not modify files outside the scope of the task. Don't disable lint rules or type checks to make errors go away.
- Do not add new dependencies without asking first.
- If requirements are unclear, ask instead of guessing.

### OpenSpec + Superpowers

Superpowers (Claude Code plugin) does the thinking and the build discipline; OpenSpec owns the files. These rules
override Superpowers' defaults: never write to `docs/superpowers/`, and no separate plan file.

Before starting, designing, building or finishing a change, read `openspec/WORKFLOW.md`: the steps from slicing
a feature to the learning interview (steps 0–7).

No git worktrees. No commits unless asked (Superpowers commits after each task by default), with one exception: in
subagent-driven development, commit each task on the current feature branch without asking, so the reviewer
subagent can review that task's commit. Never commit to `main`, push or merge without asking.

Before merging a branch into `main`: run the `reviewer` agent on the whole branch (`main...HEAD`) and fix its
critical and important findings, each code fix with a failing test first. Merge only when the user says so.

## Checks

What runs by itself, and what doesn't (details in each script's header comment):

| Script                                | Runs when                                                                                                                                                                                                                                                                                                                                    | Triggered by                     | Automatic? |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ---------- |
| `.claude/hooks/format.sh`             | after each file edit (Edit/Write); formats it, reports lint errors it can't fix, and Mermaid diagram errors in `.md` files (drawn with mermaid-cli in the installed Chrome)                                                                                                                                                                  | Claude Code hook (`PostToolUse`) | ✅         |
| `.claude/hooks/checks.sh`             | before a turn ends, if `web/` or `pipeline/` has uncommitted changes; a failure comes back to fix                                                                                                                                                                                                                                            | Claude Code hook (`Stop`)        | ✅         |
| `.claude/hooks/protect-database.sh`   | before each shell command; blocks writes into `closet-agent/database/` (reads are fine); asks when inline Python/Node names it and writes something                                                                                                                                                                                          | Claude Code hook (`PreToolUse`)  | ✅         |
| `.claude/hooks/project-bash-rules.sh` | before each shell command; blocks naming `.env`, e2e during a verify run, `git worktree`; asks before `DROP`/`DELETE` without `WHERE`, `eval:outfit` and `rules-eval.mts --run` (paid), installing packages, deleting test files; blocks archiving a change with open tasks; the `reviewer` agent can't write, change git or make paid calls | Claude Code hook (`PreToolUse`)  | ✅         |
| `.claude/hooks/project-edit-rules.sh` | before each file edit; blocks `docs/superpowers/`; asks before editing `manual_labels.json`, dependency files, adding `eslint-disable`/`@ts-ignore`/`noqa`, or removing or skipping a test                                                                                                                                                   | Claude Code hook (`PreToolUse`)  | ✅         |
| `.githooks/pre-commit`                | on every `git commit`: refuses staged secrets (`.env` files, key-like text) and images (photos are personal). If UI files are staged (`web/src/app/`, `web/src/components/`, `web/e2e/`, …), also runs `npm run test:e2e`                                                                                                                    | Git hook                         | ✅         |
| `.github/workflows/checks.yml`        | on every push and pull request: lint, typecheck, unit tests, Ruff, Python tests, e2e (fake data, no Claude calls)                                                                                                                                                                                                                            | GitHub Actions                   | ✅         |
| `verify.sh` (verify skill)            | for changes a user can see, or when asked; never on its own                                                                                                                                                                                                                                                                                  | the agent or the user            | ❌         |

- The Claude Code hooks only run in Claude Code. Other agents: format by hand (`npm run format` from
  `closet-agent/web/`, `ruff format`) and run the table below yourself.
- The Git hook needs a one-time setup per clone: `git config core.hooksPath .githooks`. Skip it in an emergency
  with `git commit --no-verify`.

Before calling a change done, run what applies (commands from `closet-agent/web/`, after
`export PATH=$PWD/../.tools/node/bin:$PATH`):

| You changed                                                                      | Run                                                                                      |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| anything in `web/`                                                               | `npm run lint && npm run typecheck && npm test` — all three must pass                    |
| `pipeline/`                                                                      | `npm run test:py`                                                                        |
| pages, components or `e2e/` (UI)                                                 | `npm run test:e2e` — also runs by itself on `git commit` (pre-commit hook)               |
| anything a user can see                                                          | the `verify` skill (see `web/AGENTS.md`, Testing)                                        |
| the chat prompt or the `recommend_outfit` tool input                             | `scripts/rules-eval.mts` (header: how to run); `--run` = 21 paid Claude calls, ask first |
| a prompt, the tag vocabulary (`taxonomy.json`), or tagging / item-matching logic | `npm run eval`, with accuracy before and after                                           |

- Every new function in `web/src/lib/` gets a unit test. Bug fixes include a test that fails before the fix:
  reproduce the bug first (run the test and see it fail for the bug's reason), then fix it.
- A test of saved data reads it back through a separate path (a new database connection, a fresh read of the file),
  never through the object that wrote it: the writer can see its own uncommitted work. This covers every save:
  saving an outfit, importing new clothes, moving data, and any future save.
- Do not delete or weaken existing tests to make them pass.
- Report what you ran, what passed or failed, and where any evidence is.

## Evals

- `npm run eval` scores Claude's tags against the hand labels in `closet-agent/pipeline/manual_labels.json`, using
  cached predictions (free). Refreshing predictions re-tags every labeled photo (about 107 Claude calls).
- Do not edit the hand-labeled data to improve scores. If the user decides a label was wrong, say so in the commit
  and report how the score moved because of it.
- The wardrobe folder is flat: a photo is known by its file name everywhere, and the user's labels live only in
  `pipeline/manual_labels.json`. No folder may carry meaning (no category folders, no folder columns, no paths with
  folders in keys).

## Python (pipeline/)

- `snake_case` for files, functions and variables. Ruff config: `closet-agent/ruff.toml`.
- Tests in `pipeline/tests/` (pytest). The database schema is `pipeline/schema.sql` (loaded by `pipeline/db.py`); the web app's tests
  read it too. Schema changes go in a new migration; never edit an existing one (there are none yet).
