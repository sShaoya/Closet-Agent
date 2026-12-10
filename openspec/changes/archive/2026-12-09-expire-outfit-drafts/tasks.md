# Tasks

## Test plan (approve before applying)

| #   | Test case                                                                                                     | Requirement                  | Scenario                   | Technique           | Level                      | Existing / new                                                                                                                 | Why it's needed                                                        |
| --- | ------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------- | ------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| 1   | A draft 1 ms under 24 hours old still loads                                                                   | Expires after 24 hours       | Collage within 24 hours    | Boundary            | Unit                       | New                                                                                                                            | Expiring too early (off by one, seconds vs ms) loses a photo in review |
| 2   | A draft 1 ms over 24 hours old loads as missing                                                               | Expires after 24 hours       | Collage after 24 hours     | Boundary            | Unit                       | New                                                                                                                            | Never expiring: the bug this change fixes                              |
| 3   | Make collage on a 25-hour-old draft replies "expired", adds no outfit row, writes no outfit file              | Expires after 24 hours       | Collage after 24 hours     | Failure case        | Integration (temp data)    | New                                                                                                                            | An old draft saved anyway, or a half-saved outfit                      |
| 4   | Clean-up deletes a 25-hour-old draft (both files), keeps a 1-hour-old draft and a saved outfit's files        | Deleted when next photo sent | Clean-up on the next photo | Equivalence classes | Unit (temp data)           | New                                                                                                                            | Deleting too much (saved outfits, a draft in review) or too little     |
| 5   | Clean-up with no drafts folder, or when deleting a file throws, does not throw and logs the error             | Deleted when next photo sent | Clean-up fails             | Failure case        | Unit                       | New                                                                                                                            | A clean-up error blocking the user's new photo                         |
| 6   | Sending a photo deletes an old draft even when the Claude call fails (so clean-up runs first)                 | Deleted when next photo sent | Clean-up on the next photo | State transition    | Integration (Claude faked) | New                                                                                                                            | Clean-up written but never called, or called after Claude              |
| 7   | Drafts save, load, delete; ids can't leave the folder; a missing draft replies "expired"                      | Expires after 24 hours       | Collage after 24 hours     | Regression          | Unit / integration         | Existing: `db.test.ts` "saves, loads and deletes drafts", "never lets a draft id…", `finalizeOotd` "rejects an expired draft…" | Keeps today's behavior                                                 |
| 8   | Within 24 hours a draft saves as usual                                                                        | Expires after 24 hours       | Collage within 24 hours    | Regression          | Integration                | Existing: `ootd.test.ts` "saves exactly the confirmed items…"                                                                  | A fresh draft must still save                                          |
| 9   | In the app: send a photo, make its draft 25 hours old in the run's data copy, tap Make collage, see the reply | Expires after 24 hours       | Collage after 24 hours     | End to end          | In-app (verify skill)      | New                                                                                                                            | The reply reaching the chat; costs 1 + N Claude calls, run once        |

**Left out:**

- An integration test that `analyzeOotd` still returns a result when clean-up fails: #5 proves `deleteOldDrafts` never
  throws, and #6 proves `analyzeOotd` calls it, so this would test the same path again.
- Exactly 24 hours: #1 and #2 sit 1 ms on either side.
- A Playwright e2e test: sending a photo calls Claude, which would cost money on every commit; #9 covers it once.
- In-app check of the clean-up: it needs a second photo (another 1 + N calls) and #4 and #6 cover it.

**SPEC GAP:** none new. After the expired reply the review card stays open and tapping again gives the same reply;
that is today's behavior and a non-goal in `design.md`.

## 1. Draft expiry

- [x] 1.1 Drafts older than 24 hours load as missing, so Make collage gives the expired reply; verify tests #1, #2,
      #3 pass and #7, #8 still pass
  - Files: modify `closet-agent/web/src/lib/storage.ts`; tests in `closet-agent/web/tests/db.test.ts` (#1, #2) and
    `closet-agent/web/tests/ootd.test.ts` (#3)
  - Interfaces: produces `DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000` (exported) and
    `loadDraft(id: string, now = Date.now()): { photo: Buffer; meta: unknown } | undefined`; `finalizeOotd` keeps
    calling `loadDraft(draftId)` unchanged
  - Failing tests first. In `db.test.ts`, describe "draft expiry": save a draft, set both its files' modified time to
    a whole second `T` with `fs.utimesSync(file, T, T)` (files at `<dir>/outfits/drafts/<id>.jpg` and `.json`), then
    - "loads a draft 1 ms under 24 hours old": `loadDraft(id, T * 1000 + DRAFT_MAX_AGE_MS - 1)` is defined
    - "treats a draft 1 ms over 24 hours old as missing": `loadDraft(id, T * 1000 + DRAFT_MAX_AGE_MS + 1)` is
      `undefined`
  - In `ootd.test.ts`, "refuses a draft older than 24 hours without saving anything": `saveDraft(photo, {})`, set its
    files' modified time to 25 hours ago, then `finalizeOotd(id, [shoes], "2026-11-22")` equals
    `{ isSaved: false, message: "This outfit photo has expired. Please send it again." }`, `outfitRows()` has the
    same length as before, and no new file appears in `<dir>/outfits/` (outside `drafts/`)
  - Run `npm test -- db ootd`: #1 passes already (today nothing expires), #2 and #3 fail
  - Code: age = `now` minus the `.jpg` file's `mtimeMs` (from `fs.statSync`, inside the existing `try`); return
    `undefined` when age > `DRAFT_MAX_AGE_MS`
  - Run `npm run lint && npm run typecheck && npm test`: all pass

## 2. Clean-up when the next photo is sent

- [x] 2.1 Add `deleteOldDrafts` to `storage.ts`; verify tests #4 and #5 pass
  - Files: modify `closet-agent/web/src/lib/storage.ts`; tests in `closet-agent/web/tests/db.test.ts`
  - Interfaces: consumes `DRAFT_MAX_AGE_MS` (1.1); produces `deleteOldDrafts(now = Date.now()): void`
  - Failing tests first, describe "deleteOldDrafts":
    - "deletes drafts older than 24 hours and nothing else": draft A aged 25 hours, draft B aged 1 hour, and
      `writeOutfitFiles({ photo, collage, wornOn: "2026-11-22" })` aged 25 hours; after `deleteOldDrafts()`, A's
      `.jpg` and `.json` are gone, `loadDraft(B)` is defined, and both outfit files still exist
    - "never throws": with `<dir>/outfits/drafts` removed, `deleteOldDrafts()` does not throw; with an old draft and
      `vi.spyOn(fs, "rmSync")` throwing, it does not throw and `console.error` (spied) was called; restore both spies
  - Run `npm test -- db`: fails (`deleteOldDrafts` is not exported)
  - Code: list `DRAFTS_DIR`, delete each file whose `mtimeMs` is more than `DRAFT_MAX_AGE_MS` before `now`; only
    files directly in `DRAFTS_DIR`; catch every error and `console.error` it
  - Run `npm run lint && npm run typecheck && npm test`: all pass

- [x] 2.2 Call `deleteOldDrafts()` first in `analyzeOotd`; verify test #6 passes
  - Files: modify `closet-agent/web/src/lib/ootd.ts` (first line of `analyzeOotd`, before the photo is resized);
    test in `closet-agent/web/tests/ootd.test.ts`
  - Interfaces: consumes `deleteOldDrafts()` (2.1)
  - Failing test first, in describe "analyzeOotd": "deletes drafts older than 24 hours first, even when Claude
    fails": `saveDraft(photo, {})` aged 25 hours, `ask.mockRejectedValue(new Error("Claude down"))`, then
    `await expect(analyzeOotd(photo)).rejects.toThrow("Claude down")` and `drafts()` holds no file starting with
    that id
  - Run `npm test -- ootd`: fails (the old draft is still there)
  - Code: one call at the top of `analyzeOotd`; update the file's header comment to mention the clean-up
  - Run `npm run lint && npm run typecheck && npm test`: all pass

## 3. Spec and in-app check

- [x] 3.1 Remove the expiry question from `## Open questions` in `openspec/specs/outfit-logging/spec.md` (remove the
      section if it is then empty); verify `openspec validate outfit-logging --type spec --strict` passes
- [x] 3.2 In-app check #9 with the verify-closet-agent skill (1 + N Claude calls, run once): send an outfit photo,
      set its draft files in `closet-agent/.verify/<run>/data/outfits/drafts/` to 25 hours old with `touch -t`,
      confirm the rows, tap Make collage; verify the chat shows "This outfit photo has expired. Please send it again."
      and `"$V" db "SELECT COUNT(*) FROM outfits"` is unchanged; evidence in `.verify/<run>/evidence/`
  - Add this check as an "Expired photo" section to `.claude/skills/verify-closet-agent/features/outfit-photo.md`

## Workflow follow-up

- Before archive: run the `reviewer` agent on the change and fix its critical and important findings.
- Archive the change, then confirm the two new requirements are in `openspec/specs/outfit-logging/spec.md`.
