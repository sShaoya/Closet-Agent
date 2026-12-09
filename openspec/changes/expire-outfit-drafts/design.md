# Design

## Context

A draft is two files in `database/outfits/drafts/`: `<id>.jpg` (the photo) and `<id>.json` (Claude's suggestions).
`lib/ootd.ts` writes one in `analyzeOotd` and reads it in `finalizeOotd`; `lib/storage.ts` owns the files
(`saveDraft`, `loadDraft`, `deleteDraft`). Today a draft is gone only after a successful save. A missing draft
already gives the "expired" reply, and the chat already shows that reply and keeps the review card open.

## Goals / Non-Goals

**Goals:** one 24-hour rule used by both expiry and clean-up; testable without waiting a day.

**Non-Goals:** changing the chat UI, the API responses or the database.

## Decisions

**Age comes from the draft file's modified time, not from the id.** The id starts with a timestamp, but ids come
back from the browser, and clean-up must also handle any odd file in the folder. Alternative (parse the id): no
file system call, but trusts browser input and can't age files with unexpected names.

**`loadDraft` treats a draft older than 24 hours as missing.** `finalizeOotd` already turns "missing" into the
expired reply, so it needs no change. Alternative (check age in `finalizeOotd`): splits the rule across two files.

**Clean-up runs in `analyzeOotd`, just before `saveDraft`.** It deletes every file in the drafts folder older than 24
hours. Alternative (a cron or launchd job): extra setup on the Mac now and on Vercel later, and it can stop running
without anyone noticing. Alternative (clean up in `finalizeOotd`): never runs if the user stops saving outfits.

**Both functions take `now` as a parameter (default: the current time)**, so unit tests can set a file's time with
`fs.utimesSync` and pass a later `now`.

**Files that change:** `web/src/lib/storage.ts` (`DRAFT_MAX_AGE_MS`, age check in `loadDraft`, new
`deleteOldDrafts`) and `web/src/lib/ootd.ts` (calls `deleteOldDrafts`). No SQL, no prompts. Claude calls per action
are unchanged: analysing a photo 1 + N, saving 0.

## Risks / Trade-offs

- [A clean-up error, such as a locked file, would stop the photo from being analysed] → clean-up catches and logs
  its own errors and never throws.
- [Copying `database/` (the verify skill does) resets file times, so old drafts look new in the copy] → only
  affects test copies; the real folder keeps its times.
- [The 2 leftover drafts from Nov 15 are deleted the next time a photo is sent] → intended: they can no longer be
  saved.
