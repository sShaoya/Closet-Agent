# AGENTS.md

Instructions for AI coding agents working anywhere in this repo. Rules for the Next.js app's code are in
`closet-agent/web/AGENTS.md`; read it before changing anything under `closet-agent/web/`.

## What this is

Closet Agent: a chat-based wardrobe assistant for one user. Send an outfit photo → the agent finds the pieces in the
wardrobe → the user confirms → it saves the outfit with a collage. Wardrobe, Stats and Calendar pages show the data.

```
closet-agent/web/        # Next.js app (UI, API routes, all Claude calls at runtime) — see its AGENTS.md
closet-agent/pipeline/   # Python scripts: import + tag photos, hand labels, evals
closet-agent/database/   # wardrobe photos (import input), closet.db (old, frozen), pglite/ (local copy), outfits/ (git-ignored)
                         # The cloud (Supabase) is the only live copy of the data: closet-agent/DEPLOY.md
closet-agent/.tools/     # local Node (not on the system PATH); closet-agent/.venv = Python
openspec/                # specs (openspec/specs/) and changes; config.yaml = how to write them
.claude/skills/          # verify-closet-agent: drive the app in Chrome on a copy of the data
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

0. Slice: before brainstorming a feature that brings in more than 2 unfamiliar concepts or would need more than
   about 8 tasks, propose a list of small changes. Each one brings in at most 1–2 major new concepts, leaves the app
   working and can be verified on its own. The user picks the order; each slice is its own OpenSpec change.
1. Create the change: `openspec new change <name>`. Ask the user for its learning focus: one of AI agent design,
   system architecture or building with AI. Suggest 2–3 learning questions they should be able to answer at the end
   (e.g. "Why 3 Claude calls, not 2?"); the user edits them. They go in `proposal.md`.
2. Brainstorm, what to build: the first part of `superpowers:brainstorming`. Grill me: interview the user about
   what they want, one question at a time, until you both understand it the same way: who uses it and when, the main
   scenarios step by step, unusual cases (nothing matches, a bad photo, no connection), what is out of scope, and how
   they will know it works. Ask open questions and let the user answer in their own words first; then give your
   recommended answer and why. No yes/no menus of features. End with the agreed requirements as a short list for the
   user to confirm; step 4 turns them into `proposal.md` and the specs. Don't start step 3 until the user has
   confirmed the list. The user can say "grill me" at any time to go back to this.
3. Design, how to build it: the rest of `superpowers:brainstorming`, as a conversation in which the user forms the
   design, not a finished design handed over for review:
   - Start with a decision list: every decision this change needs, each marked core / good to know / builder's
     call, with one line on why it matters. The user picks the order. Builder's-call items are only listed.
   - For a decision inside the learning focus, ask for the user's own idea first, then compare it with the options.
     Decisions outside it can be decided faster: explain briefly and recommend.
   - One significant decision at a time, in layers: the problem → how it works today → what must change → options
     and trade-offs → how the chosen one works → components, interfaces and files. Go a layer deeper only when the
     user is ready.
   - Explain each unfamiliar technology inside the problem it solves, before asking the user to choose, and name the
     transferable principle behind the choice.
   - Decide routine and minor details yourself, and list them for the user instead of asking about each one.
   - `design.md` records only decisions already discussed. Anything new, including what the builder check raises,
     goes to the user first; a decision the user hasn't made is marked as proposed, needing approval.

   Save the design to `openspec/changes/<name>/design.md`, following the `design` rules in `openspec/config.yaml`.
   Then go to step 4, not to `writing-plans`.

4. Specs and low-level design: `openspec-propose` for the same change. It keeps the existing `design.md`,
   writes `proposal.md` and `specs/`, then `test-plan.md`, then `tasks.md` with `superpowers:writing-plans` (formats
   in the `tasks` rules of `openspec/config.yaml`). Stop for the user to approve the top layer of `test-plan.md`
   before building.
5. Build: by default, `openspec-apply-change` in this session, using `superpowers:test-driven-development` for each
   task. For a change with more than about 5 tasks, ask the user whether to use
   `superpowers:subagent-driven-development` instead (a new subagent builds each task from `tasks.md`, a reviewer
   subagent checks that task's commit; costs many more tokens). When asking, say that it commits each task on the
   current branch without asking; if that branch is `main`, create a feature branch first. When it finishes, skip
   its `finishing-a-development-branch` step and go to step 7. Never `executing-plans`.
   If a task needs to change a decision or an interface in `design.md`, stop and tell the user before changing it;
   once they agree, update `design.md` in the same task.
6. Bugs: `superpowers:systematic-debugging`. Before ticking a task: `superpowers:verification-before-completion` and
   the Checks below.
7. Finish: before `openspec-archive-change`, every box in `tasks.md` must be `[x]` and the Checks must pass. Then run
   the `reviewer` agent on the change and fix its critical and important findings (each code fix with a failing
   test first). If anything is missing, go back to step 5; after 5 rounds, stop and report to the user.
   Before archiving, give the user a one-screen report: each risk from `test-plan.md` with its evidence; whether
   anything in `design.md` changed and why; and 1–2 files in the learning focus to read, with what to look at in
   each.
8. Learn: interview the user on the change's learning questions, like an interviewer: they answer without looking,
   then compare with the code and `design.md`; follow-up questions go deeper where an answer is thin. Use the
   `learn-change` skill if it is installed in the user's own skills folder. Gaps send the user back to the files
   from step 7, not to a longer explanation.

No git worktrees. No commits unless asked (Superpowers commits after each task by default), with one exception: in
subagent-driven development, commit each task on the current feature branch without asking, so the reviewer
subagent can review that task's commit. Never commit to `main`, push or merge without asking.

Before merging a branch into `main`: run the `reviewer` agent on the whole branch (`main...HEAD`) and fix its
critical and important findings, each code fix with a failing test first. Merge only when the user says so.

## Checks

What runs by itself, and what doesn't (details in each script's header comment):

| Script                     | Runs when                                                                                                                                                                   | Triggered by                     | Automatic? |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ---------- |
| `.claude/hooks/format.sh`  | after each file edit (Edit/Write); formats it, reports lint errors it can't fix, and Mermaid diagram errors in `.md` files (drawn with mermaid-cli in the installed Chrome) | Claude Code hook (`PostToolUse`) | ✅         |
| `.claude/hooks/checks.sh`  | before a turn ends, if `web/` or `pipeline/` has uncommitted changes; a failure comes back to fix                                                                           | Claude Code hook (`Stop`)        | ✅         |
| `.githooks/pre-commit`     | on `git commit`, if UI files are staged (`web/src/app/`, `web/src/components/`, `web/e2e/`, …); runs `npm run test:e2e`                                                     | Git hook                         | ✅         |
| `verify.sh` (verify skill) | for changes a user can see, or when asked; never on its own                                                                                                                 | the agent or the user            | ❌         |

Also in `.claude/settings.json`: reading or editing `closet-agent/.env` is blocked; editing files in
`closet-agent/database/` with file tools is blocked (shell commands are not, so the Safety rules still apply); the
user is asked before `import_wardrobe.py`, `tagger.py` or `evaluate.py --refresh` (they call Claude).

- The Claude Code hooks only run in Claude Code. Other agents: format by hand (`npm run format` from
  `closet-agent/web/`, `ruff format`) and run the table below yourself.
- The Git hook needs a one-time setup per clone: `git config core.hooksPath .githooks`. Skip it in an emergency
  with `git commit --no-verify`.

Before calling a change done, run what applies (commands from `closet-agent/web/`, after
`export PATH=$PWD/../.tools/node/bin:$PATH`):

| You changed                                                                       | Run                                                                        |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| anything in `web/`                                                                | `npm run lint && npm run typecheck && npm test` — all three must pass      |
| `pipeline/`                                                                       | `npm run test:py`                                                          |
| pages, components or `e2e/` (UI)                                                  | `npm run test:e2e` — also runs by itself on `git commit` (pre-commit hook) |
| anything a user can see                                                           | the `verify-closet-agent` skill (see `web/AGENTS.md`, Testing)             |
| a prompt, the tag vocabulary (wardrobe folders), or tagging / item-matching logic | `npm run eval`, with accuracy before and after                             |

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
- After moving photos between wardrobe folders, run `pipeline/sync_labels.py` (labels and eval cache follow the
  photo) and update the item's path in Supabase (`items.image_path`) and its Storage key too, or the next import adds a
  duplicate.

## Python (pipeline/)

- `snake_case` for files, functions and variables. Ruff config: `closet-agent/ruff.toml`.
- Tests in `pipeline/tests/` (pytest). The database schema is `SCHEMA` in `pipeline/db.py`; the web app's tests
  read it too. Schema changes go in a new migration; never edit an existing one (there are none yet).
