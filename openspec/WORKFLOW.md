# Change workflow: OpenSpec + Superpowers

How to take a new feature or behavior change from idea to learning interview. `AGENTS.md` points here; its rules
(Safety, Checks, commits and merging) still apply at every step.

Superpowers (Claude Code plugin) does the thinking and the build discipline; OpenSpec owns the files. These rules
override Superpowers' defaults: never write to `docs/superpowers/`, and no separate plan file.

0. Slice: before brainstorming a feature that brings in more than 2 unfamiliar concepts or would need more than
   about 8 tasks, propose a list of small changes. Each one brings in at most 1–2 major new concepts, leaves the app
   working and can be verified on its own. The user picks the order; each slice is its own OpenSpec change.
1. Create the change: `openspec new change <name>`. Ask the user for its learning focus: one of AI agent design,
   system architecture or building with AI. Suggest 2–3 learning questions they should be able to answer at the end
   (e.g. "Why 3 Claude calls, not 2?"); the user edits them. They go in `proposal.md`.
2. High-level design: `superpowers:brainstorming`, as a conversation in which the user forms the design, not a
   finished design handed over for review:
   - Start with a decision list: every decision this change needs, each marked core / good to know / builder's
     call, with one line on why it matters. The user picks the order. Builder's-call items are only listed.
   - For a decision inside the learning focus, ask for the user's own idea first, then compare it with the options.
     Decisions outside it can be decided faster: explain briefly and recommend.
   - One significant decision at a time, in layers: the problem → how it works today → what must change → options
     and trade-offs → how the chosen one works → components, interfaces and files. Go a layer deeper only when the
     user is ready.
   - Explain each unfamiliar technology inside the problem it solves, before asking the user to choose, and name the
     transferable principle behind the choice.
   - Show the core decisions on a local HTML page with the `decision-page` skill, if it is installed in the user's own
     skills folder. Add each decision to the page when the conversation reaches it. The conversation stays in chat, and
     `design.md` stays the only official record. Skip the page when the change has only one simple core decision.
   - Decide routine and minor details yourself, and list them for the user instead of asking about each one.
   - `design.md` records only decisions already discussed. Anything new, including what the builder check raises,
     goes to the user first; a decision the user hasn't made is marked as proposed, needing approval.

   Save the design to `openspec/changes/<name>/design.md`, following the `design` rules in `openspec/config.yaml`.
   Then go to step 3, not to `writing-plans`.

3. Requirements and low-level design: `openspec-propose` for the same change. It keeps the existing `design.md`,
   writes `proposal.md` and `specs/`, then `test-plan.md`, then `tasks.md` with `superpowers:writing-plans` (formats
   in the `tasks` rules of `openspec/config.yaml`). Stop for the user to approve the top layer of `test-plan.md`
   before building.
4. Build: by default, `openspec-apply-change` in this session, using `superpowers:test-driven-development` for each
   task. For a change with more than about 5 tasks, ask the user whether to use
   `superpowers:subagent-driven-development` instead (a new subagent builds each task from `tasks.md`, a reviewer
   subagent checks that task's commit; costs many more tokens). When asking, say that it commits each task on the
   current branch without asking; if that branch is `main`, create a feature branch first. When it finishes, skip
   its `finishing-a-development-branch` step and go to step 6. Never `executing-plans`.
   If a task needs to change a decision or an interface in `design.md`, stop and tell the user before changing it;
   once they agree, update `design.md` in the same task.
5. Bugs: `superpowers:systematic-debugging`. Before ticking a task: `superpowers:verification-before-completion` and
   the Checks in `AGENTS.md`.
6. Finish: before `openspec-archive-change`, every box in `tasks.md` must be `[x]` and the Checks must pass. Then run
   the `reviewer` agent on the change and fix its critical and important findings (each code fix with a failing
   test first). If anything is missing, go back to step 4; after 5 rounds, stop and report to the user.
   Before archiving, give the user a one-screen report: each risk from `test-plan.md` with its evidence; whether
   anything in `design.md` changed and why; and 1–2 files in the learning focus to read, with what to look at in
   each.
   Then, after the reviewer fixes and the final Checks, build the learning page with the `learn-change` skill, if it
   is installed in the user's own skills folder: a local file, from the final diff, `design.md` and the verification
   results. Its prediction questions must not use or answer the learning questions in `proposal.md`; step 7 asks
   those. Skip the page for a small change with only one idea; the report is enough.
7. Learn: interview the user on the change's learning questions, like an interviewer: they answer without looking,
   then compare with the code and `design.md`; follow-up questions go deeper where an answer is thin. Use the
   `learn-change` skill (its Check and Close sections) if it is installed in the user's own skills folder; the page
   from step 6 stays closed and is not built again. Gaps send the user back to the files from step 6, not to a
   longer explanation.
