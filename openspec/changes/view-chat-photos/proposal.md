# Proposal

## Why

Tapping a photo you sent in the chat does nothing, and the chat only shows a small copy (GitHub #7). You can't
check the details of what you sent, for example which jeans you wore.

## What Changes

- Tap a photo you sent → it opens sharp (1568 px) in a new tab, like the collage does today. This works for 24 hours
  after sending, for every photo, outfit or not.
- After 24 hours, the tab shows "This photo has expired". The small photo stays in the chat.
- The server keeps a copy (the draft) of every sent photo for 24 hours. Today it keeps one only for outfit photos,
  and deletes it as soon as the outfit is saved.
- Saving an outfit is safe to repeat: if the same Make collage request arrives twice (double tap, network retry),
  the outfit is saved once and both get it back. If the repeat asks for different items or a different date, it
  gets an error and nothing changes.
- The `outfits` table gets a `draft_id` column (unique), in the local and the cloud database.

**Out of scope:** #1 (photos look oddly sized in the chat); a full-screen viewer inside the app; editing or deleting
a saved outfit; keeping photos longer than 24 hours; cleaning up leftover outfit files (#18).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `outfit-logging`: every sent photo can be opened full size for 24 hours; photos that aren't outfits are kept for
  24 hours too (no outfit is saved); the draft is kept after saving; saving is safe to repeat.

## Impact

- `closet-agent/web/src/lib/ootd.ts`, `lib/db/outfits.ts`, `lib/types.ts` (`lib/storage/index.ts` unchanged: `deleteDraft` is now used only by tests)
- New route `app/api/drafts/[id]/photo/route.ts`; `app/api/ootd/route.ts` returns `draftId` for every photo
- `components/chat/useChatActions.ts`, `components/chat/message/UserMessage.tsx`
- `pipeline/schema.sql` + a migration for `outfits.draft_id`; the cloud database needs it before the deploy
- No new dependencies. No change to prompts or the number of Claude calls.

## Learning

**Focus:** system architecture

1. Why does tapping a photo open the server's 1568 px draft, instead of a bigger copy saved in the chat history?
2. What is the idempotency key in this change? Why is it a unique database column, and not a "saved" note in the
   draft file?
3. Deleting the draft used to stop double saves. Why can we keep the draft now, and what stops a double save
   instead?
