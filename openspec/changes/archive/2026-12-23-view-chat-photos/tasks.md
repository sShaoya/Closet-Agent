# Tasks

Run commands from `closet-agent/web/` after `export PATH=$PWD/../.tools/node/bin:$PATH`. Case numbers point to
`test-plan.md` (bottom layer). Before ticking any task: `npm run lint && npm run typecheck && npm test` all pass.

## 1. The `draft_id` column

- [x] 1.1 Add `outfits.draft_id` (unique, empty for old outfits) and the queries that use it; verify cases 10 and 11
      pass and `npm run test:py` passes
  - Files: modify `closet-agent/pipeline/schema.sql`, `closet-agent/web/src/lib/db/outfits.ts`; tests in
    `closet-agent/web/tests/db.test.ts`
  - Migration: append to `schema.sql`, after `CREATE TABLE IF NOT EXISTS outfits`:
    `ALTER TABLE outfits ADD COLUMN IF NOT EXISTS draft_id TEXT UNIQUE;` (safe to run again, like the rest of the
    file). PGlite runs `schema.sql` on start; the cloud gets it in task 5.1
  - Interfaces: produces
    - `insertOutfit(o: { photoPath; collagePath; wornOn; tags; itemIds; draftId?: string | null }): Promise<number>`
      (throws on a second row with the same `draftId`)
    - `findOutfitByDraft(draftId: string): Promise<{ id: number; wornOn: string; itemIds: number[] } | undefined>`
    - `isUniqueViolation(e: unknown): boolean`: true when `e.code === "23505"` (Postgres and PGlite both use it)
  - Failing tests first, describe "outfits.draft_id":
    - case 10 "allows one outfit per draft, and any number without one": two `insertOutfit` with `draftId: null`
      both succeed; a second with `draftId: "abc12345"` rejects and `isUniqueViolation(err)` is true; read back with
      `testQuery("SELECT count(*) …")`: one row for that draft
    - "finds the outfit saved from a draft": after `insertOutfit({ …, itemIds: [b, a], draftId: "abc12345" })`,
      `findOutfitByDraft("abc12345")` equals `{ id, wornOn, itemIds: [a, b] }` (sorted); unknown id → `undefined`
    - case 11 "adds draft_id to a database that already has outfits": a fresh `new PGlite()` in memory; run
      `schema.sql` with the `ALTER … draft_id` line removed, insert one outfit, then run the full `schema.sql` twice;
      the old outfit is still there with `draft_id` NULL, and inserting one with a `draft_id` works
  - Code: `insertOutfit` writes `draft_id`; `findOutfitByDraft` selects the row and its item ids (same `ARRAY(…)` as
    `listOutfitsBetween`)
  - `draftId` is optional, so the existing callers stay as they are

## 2. Saving an outfit is safe to repeat

- [x] 2.1 Keep the draft after saving, and answer a repeated request from the saved outfit; verify cases 2, 3, 4, 6,
      7 and 23 pass
  - Files: modify `closet-agent/web/src/lib/ootd.ts`; tests in `closet-agent/web/tests/ootd.test.ts`
  - Interfaces: consumes `insertOutfit`, `findOutfitByDraft` (1.1). `finalizeOotd(draftId, itemIds, wornOn)` keeps its
    signature and `FinalizeResult` type. Produces in `ootd.ts` (not exported):
    `differs(saved: { wornOn: string; itemIds: number[] }, itemIds: number[], wornOn: string): string | null`, the
    error message or null; items compared as a set (`new Set`, sorted)
  - Failing tests first, in "saving an outfit (finalize route)":
    - case 2: change the existing "… deletes the draft …" test: the name says "keeps the draft", and
      `loadDraft(draftId)` is defined after saving (the spec changed; the rest of the test stays)
    - case 3 "the same request again returns the saved outfit and saves nothing": save once; send the same body
      again; same `outfitId`; `outfitRows()` grows by 1 in total; no new file in `outfits/`; `ask` not called
    - case 4 "the same items in another order, one repeated, count as the same": second call with
      `[jeans, coat, jeans]` after `[coat, jeans]` → `isSaved: true`, same `outfitId`
    - case 6 "other items: refused, nothing changes": second call with `[shoes]` →
      `{ isSaved: false, message: "This photo was already saved with different items." }`; `itemsOf(outfitId)`
      unchanged; row count unchanged
    - case 7 "another date: refused": same items, date `"2026-11-21"` after `"2026-11-20"` →
      `{ isSaved: false, message: "This photo was already saved with a different date." }`
    - case 23 "a photo that isn't an outfit can't be saved": `saveDraft(photo, { isOutfit: false })` then
      `finalizeOotd(id, [shoes], …)` → `{ isSaved: false, message: "This photo isn't an outfit, so it can't be saved." }`;
      no row added
  - Code, in this order inside `finalizeOotd`: load the draft (expired → today's message); refuse a draft whose
    `meta.isOutfit === false`; `findOutfitByDraft` → if found, return `differs(…)` as an error, or
    `{ isSaved: true, outfitId, items }` with the saved items (`getItem`, `sortForCollage`); otherwise save as today
    with `draftId`; remove the `deleteDraft` call (and its import if unused)

- [x] 2.2 Two requests at the same moment save one outfit; verify cases 5 and 8 pass
  - Files: modify `closet-agent/web/src/lib/ootd.ts`; tests in `closet-agent/web/tests/ootd.test.ts`
  - Interfaces: consumes `isUniqueViolation`, `findOutfitByDraft` (1.1), `differs` (2.1)
  - Failing tests first:
    - case 5 "two identical requests at once save one outfit": `Promise.all` of two `finalizeOotd(id, [coat, jeans],
"2026-11-20")` → both `isSaved: true` with the same `outfitId`; `testQuery` count of rows with that `draft_id`
      is 1
    - case 8 "two at once with other items: one saved, one refused": `[coat]` and `[shoes]` at once → exactly one
      `isSaved: true`; the other is the "different items" message
  - Run them: case 5 fails today with an unhandled unique error
  - Code: wrap `insertOutfit` in `try`; on `isUniqueViolation(e)`, `findOutfitByDraft` and answer like a repeat
    (2.1); rethrow anything else. The 2 files the losing request wrote stay (accepted, GitHub #18)

## 3. A draft for every sent photo

- [x] 3.1 Keep a draft and return `draftId` for photos that aren't outfits too; verify cases 1, 17 and 19 pass and
      case 18 still passes
  - Files: modify `closet-agent/web/src/lib/ootd.ts`, `closet-agent/web/src/app/api/ootd/route.ts`,
    `closet-agent/web/src/lib/types.ts`; tests in `closet-agent/web/tests/ootd.test.ts`
  - Interfaces: produces `AnalyzeResult` non-outfit branch `{ isOutfit: false; message: string; draftId: string }`
    and `AnalyzeResponse` non-outfit branch `{ isOutfit: false; text: string; draftId: string }`
  - Failing tests first:
    - case 1: change the existing "not an outfit: replies kindly, saves no draft, makes no matching calls" to
      "… keeps a draft …": the result has a `draftId`, `loadDraft(draftId)` is defined with `meta.isOutfit === false`,
      still 1 analysis call and 0 match calls
    - case 19 "the route returns draftId for a photo that isn't an outfit": call `POST` from
      `@/app/api/ootd/route` with a fake non-outfit analysis; the JSON has `isOutfit: false` and a `draftId`
    - case 17 "clean-up deletes the old kept copy of a saved outfit, and keeps its photo and collage": save an outfit
      from a draft made 25 h ago (`saveDraft(photo, {}, Date.now() - 25 h)`, saved via `insertOutfit` +
      `writeOutfitFiles` as in `db.test.ts`), then `deleteOldDrafts()`; the draft is gone, both outfit files remain.
      (It may pass at once: `deleteOldDrafts` already goes by age only. It guards against a future "skip saved
      drafts" rule.)
  - Code: in `analyzeOotd`, a non-outfit photo is saved with `saveDraft(photo, { isOutfit: false, model })` before
    returning; outfits keep today's meta plus `isOutfit: true`. A failed Claude call saves no draft (the call comes
    first)

## 4. Open the photo

- [x] 4.1 Serve a draft's photo, or an "expired" page; verify cases 12–15 pass and case 16 still passes
  - Files: create `closet-agent/web/src/app/api/drafts/[id]/photo/route.ts`; modify `closet-agent/web/src/lib/links.ts`;
    tests in new `closet-agent/web/tests/draftPhotoRoute.test.ts` and `closet-agent/web/tests/links.test.ts`
  - Interfaces: consumes `loadDraft(id, now?)` (existing, `lib/storage`). Produces
    `draftPhotoUrl(draftId: string): string` → `/api/drafts/${encodeURIComponent(draftId)}/photo`, and
    `GET` wrapped in `withAuth`
  - Failing tests first (temp data folder, like `ootd.test.ts`):
    - case 12 "a fresh draft: the photo as it was saved": 200, `Content-Type: image/jpeg`, body bytes equal the
      buffer given to `saveDraft`
    - case 13 "a draft older than 24 hours: the expired page": `saveDraft(photo, {}, Date.now() - 25 h)` → 410,
      `text/html`, body contains "This photo has expired"
    - case 14 "an unknown id: the expired page": `zzzzzzzz-00000000` → 410, same text
    - case 15 "an id that isn't a draft id": `../outfits/x` and 41 characters → 410, same text (no file read:
      `loadDraft` refuses ids outside `[a-z0-9-]{8,40}`)
    - `links.test.ts`: `draftPhotoUrl("abc12345-0f")` is `/api/drafts/abc12345-0f/photo`
  - Code: a small HTML page (title and one line, readable on a phone: `<meta name="viewport" …>`), status 410;
    the photo with `Cache-Control: private, no-store` (it must stop opening after 24 h)
  - Case 16 is `auth.test.ts` "answers 401 … for each route": it finds the new file by itself; run it and check the
    new route is in its list

## 5. The photo in the chat links to it

- [x] 5.1 The sent photo becomes a link once the server replies; verify cases 20, 21 and 22 pass
      (`npm run test:e2e`)
  - Files: modify `closet-agent/web/src/lib/types.ts`, `closet-agent/web/src/lib/chatHistory.ts`,
    `closet-agent/web/src/lib/apiClient.ts`, `closet-agent/web/src/components/chat/useChatHistory.ts`,
    `closet-agent/web/src/components/chat/useChatActions.ts`,
    `closet-agent/web/src/components/chat/message/UserMessage.tsx`; tests in `tests/chatHistory.test.ts`,
    `tests/apiClient.test.ts`, `e2e/outfit-logging.spec.ts`
  - Interfaces: consumes `draftPhotoUrl` (4.1), `AnalyzeResponse.draftId` (3.1). Produces
    - `Attachment` image branch: `{ type: "image"; url: string; fullUrl?: string }`
    - `setPhotoLink(index: number, fullUrl: string) => (h: ChatHistory) => ChatHistory` in `chatHistory.ts`, and
      `history.setPhotoLink` in `useChatHistory`; `history.add` returns the new message's index
    - `analyzeOutfitPhoto` returns `{ text: string; draftId: string; review?: Review }`
  - Failing tests first:
    - case 22 (`chatHistory.test.ts`): `setPhotoLink(0, "/api/drafts/x/photo")` sets `fullUrl` on message 0 only;
      `parseSaved(JSON.stringify(thatHistory))` keeps `fullUrl`
    - `apiClient.test.ts`: change "returns just the text when it isn't an outfit photo" to also expect `draftId`
    - case 20 (e2e): fake `/api/ootd` with `OUTFIT` and with `NOT_AN_OUTFIT` (both now with a `draftId`); after the
      reply, the user's photo is inside a link with `href` `/api/drafts/<draftId>/photo` and `target="_blank"`;
      after `page.reload()` the link is still there
    - case 21 (e2e): `/api/ootd` fulfilled with status 500 → the red error shows, and the photo is not inside a link
  - Code: `useChatActions.sendOutfitPhoto` keeps the index from `history.add(…)` for the photo and, after the reply,
    calls `history.setPhotoLink(index, draftPhotoUrl(draftId))`. `UserMessage` wraps the image in
    `<a href={fullUrl} target="_blank" rel="noreferrer">` when `fullUrl` is set, like the collage in
    `AssistantMessage`
  - (`NOT_AN_OUTFIT` in `e2e/outfit-logging.spec.ts` already got a `draftId` in 3.1, for typecheck)

## 6. Cloud database and checks

- [x] 6.1 Document the one-time cloud step; verify by reading it back
  - Files: modify `closet-agent/DEPLOY.md`
  - Add to "Daily use": before deploying `view-chat-photos`, run once
    from `closet-agent/pipeline`: `../.venv/bin/python -c "import db; db.connect()"`. It applies `schema.sql`
    (adds `outfits.draft_id`) and changes no data. Check in Supabase → Table Editor → outfits that `draft_id` exists
  - Do not run it against the cloud yourself: the user runs it before the deploy

- [x] 6.2 In-app check with the verify skill (costs 1 + N Claude calls per photo, about 2 photos): send an outfit
      photo and a non-outfit photo, open both from the chat, make the collage, open the outfit photo again
  - Follow `.claude/skills/verify-closet-agent/features/outfit-photo.md`; update that recipe with the new step
    "tap the sent photo → it opens in a new tab"
  - Evidence: screenshots in `.verify/<run>/evidence/`

## Workflow follow-up

- Manual checks from `test-plan.md` (phone, Safari and home-screen app; after the deploy).
- Before archiving: reviewer agent on the change, then the one-screen report (AGENTS.md step 6).
