# Proposal

## Why

When the user sends an outfit photo but never taps Make collage, the photo stays on disk as a draft forever: nothing
cleans drafts up (the real data already has leftovers from Nov 15). The app already says "This outfit photo has
expired", but only when a draft is missing, never because it is old. This resolves the open question in the
outfit-logging spec.

## What Changes

- A draft expires 24 hours after the photo was sent. Making the collage from an expired draft saves nothing and
  replies "This outfit photo has expired. Please send it again."
- When a new outfit photo is sent, drafts older than 24 hours are deleted first. No scheduled job (cron).
- The outfit-logging spec's open question about expiry is removed.

**Out of scope**

- A scheduled clean-up job: drafts left after the last photo stay until the next photo is sent (a few files).
- Marking an old review card in the chat as expired before the user taps it: the message appears on tap.
- Deleting drafts of photos Claude rejected or that failed analysis: those never create a draft.
- Changing how long a draft lasts from settings: 24 hours is fixed.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `outfit-logging`: unsaved photos (drafts) expire after 24 hours and are cleaned up when a new photo is sent.

## Impact

- `closet-agent/web/src/lib/storage.ts` (draft age, clean-up), `closet-agent/web/src/lib/ootd.ts` (analyze and
  finalize use them).
- Files under `database/outfits/drafts/`: old drafts get deleted. Saved outfits are not touched.
- No API, database or dependency changes. No Claude calls added.
