# Design: expire outfit drafts

## Context

When the user sends an outfit photo, `analyzeOotd` (`web/src/lib/ootd.ts`) saves a draft (`<id>.jpg` + `<id>.json`) in
`database/outfits/drafts/` via `saveDraft` (`web/src/lib/storage.ts`). Tapping "Make collage" calls `finalizeOotd`,
which loads the draft, saves the outfit and deletes the draft. A draft that is never saved stays forever. The app
already replies "This outfit photo has expired. Please send it again." when `loadDraft` finds nothing, but nothing
ever expires. The outfit-logging spec lists this as an open question.

The user's reason: an unsaved draft is useless junk. Today there are 2 old drafts (about 1 MB, from Nov 15).

## Goals / Non-Goals

Goals:

- A draft older than 24 hours can no longer be saved: "Make collage" gives the existing "expired" reply and saves
  nothing.
- Old drafts get deleted, including the ones already on disk.

Non-goals:

- A "Discard" button, or deleting a draft when the user closes the review card.
- Changing the review card after the "expired" reply (it stays open, as today).

Anti-goal: deleting a draft the user is still working on (younger than 24 hours), or any saved outfit file.

## Approaches

The user chose B.

- **A. Delete all older drafts when a new photo is sent.** Simplest, but sending two photos in a row loses the first.
- **B. Drafts expire after 24 hours; clean-up runs when a new photo is sent (chosen).** The user can leave and come
  back the same day. No background job and no extra Claude calls.
- **C. Only delete by hand (a Discard button).** Leaves forgotten drafts, like today's, on disk.

## Decisions

- **Where the code goes:** only `web/src/lib/storage.ts` and `web/src/lib/ootd.ts`. No SQL (drafts are files, not
  database rows), no new LLM calls, no prompt changes.
- **Expiry check:** `loadDraft` returns `undefined` for a draft older than 24 hours, so `finalizeOotd` gives the
  existing "expired" reply with no new code path. (Claude's call.)
- **Clean-up (lazy, no timer):** a new `deleteOldDrafts()` in `storage.ts` deletes draft files older than 24 hours.
  `analyzeOotd` calls it first, before resizing the photo or calling Claude, so it runs on every photo sent, even
  one that isn't an outfit or whose Claude call fails. `analyzeOotd` is the only place drafts are created, so the
  clean-up happens where the junk comes from; `finalizeOotd` would never run if the user never saves, and a route
  handler would put logic outside `lib/`. It catches and logs its own errors, so a failed clean-up never blocks the
  new photo. (Claude's call, approved by the user.)
- **Age:** from the file's modified time and the server's clock. The draft id also holds a timestamp, but the file
  time needs no parsing and is easy to set in tests. (Claude's call.)
- **Limit:** one constant, `DRAFT_MAX_AGE_MS` = 24 hours, in `storage.ts`.
- **LLM calls per user action:** unchanged (sending a photo: 1 + N; Make collage: 0).

## Risks / Trade-offs

- [The clean-up deletes the wrong files] → it only looks inside `outfits/drafts/`, never `outfits/`; a test checks
  that saved outfit files survive.
- [Drafts stay on disk if no new photo is sent for a long time] → acceptable: they can't be saved after 24 hours,
  and the next photo removes them.

## Migration Plan

None. The existing old drafts are deleted the first time a photo is sent after this ships.
