# Tasks

## Test plan (approve before applying)

| #   | Test case                                                                                                  | Requirement           | Scenario                   | Technique           | Level                       | Existing / new                                 | Why it's needed                                                           |
| --- | ---------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------- | ------------------- | --------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | A draft 1 ms under 24 hours old still loads                                                                | Expire after 24 hours | Collage within 24 hours    | Boundary            | Unit                        | New                                            | Expiring too early (off by one, wrong unit) loses a photo still in review |
| 2   | A draft 1 ms over 24 hours old loads as missing                                                            | Expire after 24 hours | Collage after 24 hours     | Boundary            | Unit                        | New                                            | Never expiring, the bug this change fixes                                 |
| 3   | Make collage on an old draft replies "expired" and saves no outfit                                         | Expire after 24 hours | Collage after 24 hours     | Failure case        | Integration (temp DB)       | New (extends `finalizeOotd` test in `db.test`) | An old draft saved anyway, or a half-saved outfit                         |
| 4   | Clean-up deletes a 25-hour-old draft, keeps a 1-hour-old one and every saved outfit file                   | Deleted on next photo | Clean-up on the next photo | Equivalence classes | Unit (temp folder)          | New                                            | Deleting too much (saved outfits) or too little                           |
| 5   | Clean-up with no drafts folder, or a file it can't delete, does not throw                                  | Deleted on next photo | Clean-up on the next photo | Failure case        | Unit                        | New                                            | A clean-up error blocking the user's new photo                            |
| 6   | Sending a photo runs the clean-up before the new draft is saved                                            | Deleted on next photo | Clean-up on the next photo | State transition    | Integration (Claude mocked) | New                                            | Clean-up written but never called                                         |
| 7   | A missing draft replies "expired"; drafts save, load, delete; ids can't leave the folder                   | Expire after 24 hours | Collage after 24 hours     | Failure case        | Integration                 | Existing: `db.test` drafts and `finalizeOotd`  | Keeps today's behavior                                                    |
| 8   | In the app: send a photo, make its draft 25 hours old in the copy, tap Make collage, see the expired reply | Expire after 24 hours | Collage after 24 hours     | End to end          | In-app (verify skill)       | New                                            | The reply reaching the chat; costs 1 + N Claude calls, run once           |

**Left out:** a Playwright e2e test (sending a photo calls Claude, which costs money on every commit; #8 covers it once);
exactly 24 hours (#1 and #2 sit 1 ms either side).

**SPEC GAP:** after the expired reply the review card stays open and tapping again gives the same reply. That is
today's behavior and stays out of this change.

## 1. Draft expiry

- [ ] 1.1 In `web/src/lib/storage.ts` add `DRAFT_MAX_AGE_MS` (24 h) and make `loadDraft(id, now)` return undefined
      for a draft older than that (age from the file's modified time); verify tests #1 and #2 in `tests/db.test.ts`
      pass
- [ ] 1.2 Add test #3 (`finalizeOotd` on a draft made 25 hours old with `fs.utimesSync`): verify it replies
      "expired" and no outfit row or file is written

## 2. Clean-up on the next photo

- [ ] 2.1 Add `deleteOldDrafts(now)` to `web/src/lib/storage.ts` (deletes files older than 24 h in the drafts
      folder, catches and logs its own errors); verify tests #4 and #5 pass
- [ ] 2.2 Call `deleteOldDrafts()` in `analyzeOotd` (`web/src/lib/ootd.ts`) just before `saveDraft`; verify test #6
      (Claude mocked) shows the old draft gone and the new one saved

## 3. Spec and checks

- [ ] 3.1 Remove the expiry open question from `openspec/specs/outfit-logging/spec.md`; verify
      `openspec validate outfit-logging` passes
- [ ] 3.2 Run `npm run lint && npm run typecheck && npm test` from `closet-agent/web`; verify all pass
- [ ] 3.3 In-app check #8 with the verify-closet-agent skill (1 + N Claude calls): verify the chat shows "This outfit
      photo has expired. Please send it again." and no outfit is added; evidence in `.verify/<run>/evidence/`

## Workflow follow-up

- Archive the change after the checks pass, then confirm the two new requirements are in the main outfit-logging spec.
