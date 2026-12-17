# Design: view-chat-photos

Tap your photo in the chat to see it full size (GitHub #7).

## 1 Context & Scope

|                                                     | Today                                          | After                                                                     |
| --------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------- |
| Tap your photo in the chat                          | nothing happens                                | opens the photo at 1568 px in a new tab, like the collage                 |
| Tap it more than 24 h later                         | nothing happens                                | a page says "This photo has expired"; the small preview stays in the chat |
| A photo that isn't an outfit                        | no copy kept on the server                     | kept 24 h like any other photo, so it opens too                           |
| Server copy (the draft)                             | deleted right after Make collage               | kept 24 h after sending, even after Make collage                          |
| Make collage sent twice (double tap, network retry) | 2nd try fails: "This outfit photo has expired" | 2nd try gets the same saved outfit back; nothing saved twice              |

**Goals**

- Any photo you sent opens sharp (1568 px) for 24 hours, the way messaging apps like WeChat do.
- Saving an outfit stays "exactly once", even when the same request arrives twice.

**Out of scope**

- #1 (photos look oddly sized in the chat): a separate issue.
- Editing or deleting a saved outfit.
- A full-screen viewer inside the app: the photo opens the same way the collage does today.
- Changing how long the chat itself lasts: it stays until New chat.

**Constraints**

- No new Claude calls: sending a photo still makes 1 analysis call + 1 per piece; tapping a photo makes none.
- The chat history lives in the browser (`localStorage`, about 5 MB for the whole chat), so it can only hold small
  copies of photos.
- Photos are private: every photo link needs a signed-in user, like every other route.

## 2 High-Level Architecture

```mermaid
flowchart LR
  Bubble["Photo bubble<br/>(chat, in the browser)"] -- "tap: /api/drafts/&lt;id&gt;/photo" --> Route["Draft photo route"]
  Route --> Drafts[("Drafts in storage<br/>photo + created time, 24 h")]
  Finalize["Make collage<br/>(finalize)"] --> Drafts
  Finalize --> DB[("outfits table<br/>+ draft_id, unique")]
```

- **Photo bubble**: shows the small 360 px copy; once the server has replied, links to the draft photo.
- **Draft photo route**: answers with the draft's photo while it is under 24 h old, otherwise an "expired" page.
- **Drafts**: the 1568 px server copy of every sent photo, kept 24 h, then cleaned up.
- **Make collage**: saves the outfit once per draft; the draft id is its idempotency key (an id that makes a
  repeated request return the first result instead of doing the work again).
- **outfits table**: remembers which draft each outfit came from; the database allows one outfit per draft.

## 3 Key Workflows

```mermaid
sequenceDiagram
  participant U as You (chat)
  participant S as Server
  U->>S: send photo
  S->>S: keep draft (1568 px), ask Claude
  S-->>U: reply + draft id (outfit or not)
  Note over U: bubble now links to /api/drafts/<id>/photo
  U->>S: tap photo (new tab)
  alt draft under 24 h old
    S-->>U: the photo (1568 px)
  else older, or unknown id
    S-->>U: "This photo has expired"
  end
```

```mermaid
sequenceDiagram
  participant U as You (chat)
  participant S as Server
  participant D as Database
  U->>S: Make collage (draft id, items)
  S->>D: outfit saved from this draft already?
  alt yes
    S-->>U: that outfit (nothing saved again)
  else no
    S->>D: save outfit with draft_id
    alt another request saved it first (unique draft_id)
      S-->>U: the outfit that was saved
    else
      S-->>U: the new outfit + collage
    end
  end
```

Sending fails (no connection, Claude error): the server has kept no draft and returns no draft id, so the bubble
has no link; the chat already shows the error.

## 4 Component Design & Interfaces

**`app/api/drafts/[id]/photo/route.ts`** (`GET`): new

- Does: serve a sent photo at full size
- Called by: the photo bubble's link (opens a new tab)
- In → out: draft id → the photo (JPEG), or a page "This photo has expired"

**`lib/ootd.ts`** (`analyzeOotd`): changed

- Does: ask Claude which pieces you wear in the photo, then which wardrobe item each one is (1 call + 1 per piece)
- Called by: `app/api/ootd/route.ts`
- In → out: the photo → outfit: the detected pieces, each with a suggested wardrobe item and alternatives, + `draftId`;
  not an outfit: a message
- Change: keeps a draft and returns `draftId` for every photo, not only outfits

**`lib/ootd.ts`** (`finalizeOotd`): changed

- Does: save an outfit and make its collage
- Called by: `app/api/ootd/finalize` route
- In → out: draft id, chosen item ids, date worn → the saved outfit, or a message why not
- Change: the draft id becomes the **idempotency key** (the same request sent twice is saved once):
  - before saving, look for an outfit with this `draft_id`; if there is one, return it and save nothing
  - otherwise save the outfit with its `draft_id`; if another request saved it first (the unique column refuses
    the second row), return the outfit that request saved
  - no longer deletes the draft, so a retry can still find it

**`pipeline/schema.sql`** + migration (`outfits.draft_id`): changed

- Does: store which draft each outfit came from
- Called by: `lib/db/outfits.ts`, which writes it when saving an outfit
- Change: new unique column, so the database refuses a second outfit from the same draft

**`components/chat/message/UserMessage.tsx`**: changed

- Does: show the photo you sent in the chat
- Called by: `ChatMessageView.tsx`
- In → out: a message with `attachment.fullUrl?` → the small photo, with a link to the full photo when `fullUrl` is set
- Change: adds the link

## 5 Design Decisions & Trade-offs

**Core**

**1. Which copy opens**

- Problem: the chat only keeps a 360 px copy.
- Options:
  - your original: in the browser's memory, lost on reload
  - a bigger copy in the chat history: about 9 photos would fill the browser's 5 MB
  - the server's 1568 px draft
- Choice: **the 1568 px draft**
- Why: sharp, already on the server, no extra storage.
- Cost: needs the server, and it is gone after 24 h.

**2. How long it opens**

- Problem: how long should a tapped photo keep opening?
- Options:
  - forever: switch to the saved outfit photo after Make collage
  - 24 h for every photo, then "expired"
- Choice: **24 h, then "This photo has expired"**
- Why: like WeChat; the chat itself is unchanged.
- Cost: a saved outfit's photo no longer opens from the chat after a day (it is still in Calendar).

**3. Keep the draft after saving, made safe by an idempotency key**

- Problem: deleting the draft is what stops a double save today, but the bubble now needs the draft for 24 h.
- Options:
  - a "saved" note in the draft file: two requests at the same moment can both save
  - a unique `draft_id` column on outfits
- Choice: **the database column**
- Why: the database lets only one outfit per draft exist, even for two requests at the same moment.
- Cost: a schema change in the cloud database.

**4. How it opens**

- Choice: **exactly like the collage today** (a new tab, in Safari and in the app)
- Why: both pictures behave the same.

**Good to know**

- Photos that aren't outfits get a draft too, so every photo opens the same way; such a draft can't be saved as an outfit.
- The bubble gets its link when the server replies (the bubble is shown before that).
- A failed send has no draft, so its photo doesn't open.
- The draft photo link needs sign-in, like every route.
- **Same draft id, different request** (only from a hand-made request: the app locks the card after saving): if the
  items or the date worn differ from the saved outfit, an error: "This photo was already saved with different items"
  or "… with a different date"; nothing is saved or changed. Items are compared as a set (order and repeats don't
  matter). Only an exact match gets the saved outfit back.

**Builder's call**

- Expired page wording and status code; where `fullUrl` lives in `Attachment`; test names; how the schema change
  is applied to local and cloud databases.

## 6 Failure Handling & Risks

| What can fail                                         | Effect                             | How it's handled                                                                |
| ----------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------- |
| Two Make collage requests at the same moment          | could save the outfit twice        | unique `draft_id`: the second insert fails and returns the first outfit         |
| First save worked, but the reply was lost             | today: "expired" on retry          | retry returns the saved outfit                                                  |
| Same draft id sent again with different items or date | the wrong outfit could be returned | error naming what differs; nothing changes                                      |
| A lost race leaves a written collage file nobody uses | a few unused files in storage      | accepted; a periodic clean-up of files no outfit points to, outside this change |
| Draft link opened after 24 h, or with a made-up id    | no photo                           | "This photo has expired" page; draft ids are checked against a strict pattern   |
| The cloud database misses the new column at deploy    | saving outfits fails               | apply the schema change before deploying (task + DEPLOY.md)                     |

## 7 Code Impact

- `pipeline/schema.sql` + a migration: `outfits.draft_id` (unique). SQL in `lib/db/outfits.ts`.
- `lib/ootd.ts`: draft for every photo; save once per draft; keep the draft.
- `lib/storage/index.ts`: drafts no longer deleted on save (only by age).
- `app/api/drafts/[id]/photo/route.ts` (new); `app/api/ootd/route.ts`: `draftId` for non-outfits too.
- `lib/types.ts`: `AnalyzeResponse` and `Attachment` carry the draft link.
- `components/chat/useChatActions.ts`, `components/chat/message/UserMessage.tsx`: link the bubble.
- No new dependencies, no LLM or prompt changes.
