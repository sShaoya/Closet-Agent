# Proposal: expire outfit drafts

## Why

An outfit photo the user sends but never saves stays on disk as a draft forever. After a while it is useless junk.
The app already has an "expired" reply, but nothing ever expires, and the spec lists this as an open question.

## What Changes

- A draft older than 24 hours can no longer be saved: Make collage gives the existing reply "This outfit photo has
  expired. Please send it again." and saves nothing.
- Each time the user sends a photo, drafts older than 24 hours are deleted first (lazy clean-up, no timer). Drafts
  already on disk are removed the same way.
- The open question about expiry is removed from the outfit-logging spec.

Out of scope: a Discard button, deleting a draft when the review card is closed, a different review card after the
expired reply, and a configurable time limit.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `outfit-logging`: adds two requirements: drafts expire after 24 hours, and old drafts are deleted when the next
  photo is sent.

## Impact

- Code: `web/src/lib/storage.ts` (expiry check, new `deleteOldDrafts`) and `web/src/lib/ootd.ts` (calls it).
- Data: deletes files in `database/outfits/drafts/` older than 24 hours; never touches saved outfits.
- Claude calls: none added.
