# Closet Agent architecture (Stage 1)

> How the code is put together, so you can find your way without reading every file.
> Code as on branch `stage2-outfit-recommendation` @ `2fbff7a` (2026-12-08). Paths are relative to `closet-agent/`
> unless they start with `docs/`, `openspec/` or `.claude/`.
>
> **What lives elsewhere:** what each feature must do → `openspec/specs/<capability>/spec.md` (not repeated here).
> Rules for changing code, commands and checks → `AGENTS.md` (repo root) and `web/AGENTS.md`. How to drive each
> feature in the running app → `.claude/skills/verify-closet-agent/features/`.
>
> **Labels:** **[Impl]** read in the code · **[Doc]** decision written down in the repo (source given) ·
> **[Inferred]** a reason guessed from the code, not written anywhere · **[Unknown]** not confirmed.

## 1. System overview

Closet Agent is a wardrobe assistant for one user, run on their own computer. **[Impl]** Two programs share one
data folder:

- **`web/`**: the app. Next.js (App Router), TypeScript, React 19. Pages: Chat, Wardrobe, Stats, Calendar.
- **`pipeline/`**: Python scripts that **build** the wardrobe (tag item photos with Claude, import them into SQLite)
  and measure tagging accuracy.
- **`database/`**: the shared data. Git-ignored (personal data).

```mermaid
flowchart LR
  user([Browser: phone or computer])
  subgraph web["web/ (Next.js on Node)"]
    pages["Pages (server components)<br/>/wardrobe /stats /calendar"]
    chatui["Chat (client components)<br/>/"]
    api["API routes<br/>app/api/*"]
    lib["lib/ (logic)"]
    db["lib/db/ (all SQL)"]
    llm["lib/llm/ (all Claude calls)"]
    onnx["lib/cutout.ts<br/>(local person model)"]
  end
  subgraph pipeline["pipeline/ (Python, run by hand)"]
    tag["import_wardrobe.py + tagger.py"]
    ev["evaluate.py, label apps"]
  end
  data[("database/<br/>closet.db + photos")]
  claude[[Claude API]]
  ls[(localStorage<br/>chat history)]

  user --> pages & chatui
  chatui -->|fetch JSON| api
  chatui <--> ls
  pages --> lib
  api --> lib
  lib --> db & llm & onnx
  db --> data
  lib -->|photo files| data
  llm --> claude
  tag --> claude
  tag -->|INSERT items| data
  ev --> data
```

### Technology stack

| Technology                       | Used for                                                                       | Where                                                             |
| -------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Next.js 16.4 (App Router)        | Pages, API routes, server rendering, client navigation                         | `web/src/app/`, `web/next.config.ts`                              |
| React 19.3                       | UI; server and client components                                               | `web/src/components/`                                             |
| TypeScript                       | Everything in `web/`                                                           | `web/tsconfig.json`                                               |
| Tailwind CSS 4                   | Styling (utility classes in `className`)                                       | `web/src/app/globals.css`                                         |
| `node:sqlite` (built into Node)  | SQLite database, no extra package                                              | `web/src/lib/db/`                                                 |
| `@anthropic-ai/sdk`              | Claude API calls from the web app                                              | `web/src/lib/llm/client.ts`                                       |
| `sharp`                          | Image work on the server: resize, rotate, crop, collage                        | `lib/photos.ts`, `lib/ootd.ts`, `lib/collage.ts`, `lib/cutout.ts` |
| `onnxruntime-node`               | Runs the U²-Net person-detection model locally                                 | `lib/cutout.ts`                                                   |
| `react-markdown`                 | Shows Claude's replies as Markdown                                             | `components/chat/message/AssistantMessage.tsx`                    |
| `lucide-react`                   | Icons                                                                          | components                                                        |
| Vitest, Playwright               | Unit/integration tests (`web/tests/`); end-to-end tests in Chrome (`web/e2e/`) | `web/vitest.config.mts`, `web/playwright.config.ts`               |
| Python 3, `anthropic`, Streamlit | Pipeline: tagging, import, hand-labelling apps                                 | `pipeline/`                                                       |

### Data model and storage

```mermaid
erDiagram
  items ||--o{ outfit_items : "worn in"
  outfits ||--o{ outfit_items : "contains"
  items {
    int id PK
    text image_path "unique, relative to database/"
    text folder_category "true category (the folder)"
    text folder_subcategory
    text category "Claude's prediction (the web app uses this)"
    text subcategory
    text tags "JSON: item_type, colors, pattern, warmth, description"
  }
  outfits {
    int id PK
    text photo_path
    text worn_on "YYYY-MM-DD"
    text tags "JSON: model, detected, suggestions, confirmed"
    text collage_path
  }
  outfit_items {
    int outfit_id FK
    int item_id FK
  }
```

| What                              | Stored where                                        | Notes                                                                                                             |
| --------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Schema                            | `SCHEMA` in `pipeline/db.py`                        | **[Impl]** The only copy; web tests and the e2e seed read it from there. No migrations yet **[Doc]** (AGENTS.md). |
| Items, outfits                    | `database/closet.db`                                | **[Impl]** Items are written only by the pipeline; the web app writes only outfits.                               |
| Item photos                       | `database/wardrobe/<category>/<subcategory>/*`      | **[Impl]** Never modified. The folder tree is also the list of categories (read at request time).                 |
| Outfit photos and collages        | `database/outfits/<date>-<id>.jpg`, `…-collage.jpg` | **[Impl]** `writeOutfitFiles` in `lib/storage.ts`.                                                                |
| Drafts (photo waiting for review) | `database/outfits/drafts/<id>.{jpg,json}`           | **[Impl]** Deleted only after a successful save (see §4).                                                         |
| Resized photos                    | `web/.cache/photos/*.webp`                          | **[Impl]** Rebuilt when the original is newer (`lib/photos.ts`).                                                  |
| Wear counts                       | not stored                                          | **[Impl]** Computed with SQL each time (`COUNT(DISTINCT worn_on)`, `lib/db/stats.ts`).                            |

`lib/paths.ts` is the only file that knows where the data folder is. **[Impl]** Tests and e2e runs point
`CLOSET_DATA_DIR` at a throwaway folder, so they never touch `database/`.

## 2. Shared architecture decisions

These patterns are used by several capabilities. Section 3 refers back to them instead of repeating them.

### 2.1 Server and client components

By default a component runs **on the server** (it can read the database directly and sends finished HTML). A file
that starts with `"use client"` runs **in the browser** (it can use state, clicks and browser APIs). **[Doc]**
AGENTS.md: prefer server components; add `"use client"` only for state, events or browser APIs.

| Runs in the browser (`"use client"`)   | Why                                                                                 |
| -------------------------------------- | ----------------------------------------------------------------------------------- |
| `components/NavBar.tsx`                | Open/close state of the phone drawer; `usePathname()` to highlight the current page |
| `components/chat/*` (via `ChatLoader`) | The chat history lives in `localStorage`, which only exists in the browser          |
| `components/calendar/CollageModal.tsx` | Opens a native `<dialog>` and changes the URL when it closes                        |
| `components/chat/review/*`             | Review card and item picker: clicks and local state                                 |

Everything else is a server component: the three read pages (`Wardrobe.tsx`, `Stats.tsx`, `OutfitCalendar.tsx`)
and their parts. `components/shared/ItemTile.tsx` is used on both sides, so it has no hooks and no server-only code
**[Doc]** (file header).

**Request-time rendering.** `next.config.ts` turns on `cacheComponents`. **[Impl]** Each read page wraps its server
component in `<Suspense>` (`app/*/page.tsx`), and the component calls `await connection()` before reading data. The
code comments say why: the page must use the current database, today's date and (Wardrobe) fresh random covers,
not values frozen at build time **[Doc]** (`Wardrobe.tsx`, `Stats.tsx`, `OutfitCalendar.tsx`, `api/items/route.ts`).

### 2.2 Where state lives

| State                                                   | Owner                                                                                      | Lifetime                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------ |
| Which page, tab, period, month, open day                | **The URL** (`?category=`, `?period=`, `?month=&day=`)                                     | Shareable link           |
| Phone menu open, picker open, text being typed          | **React state** (`useState`)                                                               | Until the component goes |
| Chat busy line ("Thinking…")                            | React state in `useChatActions`                                                            | One action               |
| Chat messages, review cards, what Claude gets next turn | **External store** over **`localStorage`** (`lib/chatHistory.ts` + `useSyncExternalStore`) | Until New chat           |
| Picker catalog                                          | In-memory promise in `lib/catalog.ts`                                                      | One page load            |
| Wardrobe, outfits                                       | **SQLite + files** in `database/`                                                          | Permanent                |
| Draft photo between "analyse" and "save"                | Files in `database/outfits/drafts/`                                                        | Until saved              |

There is no server-side session. **[Doc]** `api/chat/route.ts`: "The browser keeps the conversation and sends it
back each turn (no server-side session to lose)."

**URL state** means the server reads the choice from the address (`searchParams`) and renders that view. Links
build these addresses in one place, `lib/links.ts` (`wardrobeHref`, `calendarHref`). Benefits **[Impl]**: links can
be shared and bookmarked, the browser's back button works, and the read pages need no client state. Bad values fall
back to a default (unknown period → Week, bad month → this month, unknown category → first one).

### 2.3 Data fetching and API calls

| Who                            | How it gets data                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------- |
| Server components (read pages) | Call `lib/` functions directly (`listItems()`, `wearStats()`…). No HTTP, no API route.            |
| Browser code (chat, picker)    | `fetch` to our API routes, always through `lib/apiClient.ts` or `lib/catalog.ts`.                 |
| `<img>` tags                   | `/api/photos/:id?w=`, `/api/outfits/:id/photo?w=`, `/api/outfits/:id/collage` (served from disk). |

API routes (`app/api/*/route.ts`) are thin: check the input, call `lib/`, turn errors into HTTP answers. **[Impl]**

| Route                       | Method | Does                                  |
| --------------------------- | ------ | ------------------------------------- |
| `/api/chat`                 | POST   | One chat turn                         |
| `/api/ootd`                 | POST   | Analyse an outfit photo, save a draft |
| `/api/ootd/finalize`        | POST   | Make the collage, save the outfit     |
| `/api/items`                | GET    | Categories + all items for the picker |
| `/api/photos/[id]`          | GET    | An item photo, resized (WebP)         |
| `/api/outfits/[id]/photo`   | GET    | An outfit photo, resized (calendar)   |
| `/api/outfits/[id]/collage` | GET    | An outfit's collage (JPEG)            |

**Photos** are resized on demand with `sharp` and cached as WebP. Requested widths are snapped to
160/320/480/800/1200 so the cache stays small **[Doc]** (`lib/photos.ts`). Pages use plain `<img>`, not Next's
`<Image>`, because `/api/photos` already resizes and caches **[Doc]** (eslint comments in `SubcategoryTiles.tsx`,
`StatRow.tsx`).

### 2.4 Module boundaries

| Layer         | Files                                                                                                                                                       | Rule                                                                                         |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Pages         | `app/page.tsx`, `app/{wardrobe,stats,calendar}/page.tsx`, `app/layout.tsx`                                                                                  | Entry only: `<Suspense>` around one component                                                |
| Components    | `components/<feature>/*`                                                                                                                                    | Mostly display; one component per file, ≤ 200 lines **[Doc]** AGENTS.md                      |
| Browser logic | `components/chat/useChatActions.ts`, `useChatHistory.ts`, `lib/apiClient.ts`, `lib/chatHistory.ts`, `lib/review.ts`, `lib/catalog.ts`, `lib/shrinkPhoto.ts` | Talks to the server only through `/api/*`                                                    |
| API routes    | `app/api/**/route.ts`                                                                                                                                       | Thin; logic stays in `lib/`                                                                  |
| Logic         | `lib/ootd.ts`, `matching.ts`, `collage.ts`, `cutout.ts`, `wardrobe.ts`, `stats.ts`, `calendar.ts`, `dates.ts`, `format.ts`, `links.ts`                      | Pure functions where possible, so they can be unit-tested                                    |
| Files         | `lib/storage.ts`, `lib/photos.ts`, `lib/paths.ts`                                                                                                           | Only `paths.ts` knows where data lives                                                       |
| Database      | `lib/db/connection.ts` (`withDb`), `items.ts`, `outfits.ts`, `stats.ts`                                                                                     | **[Doc]** All SQL here, parameterised only; "When moving to Supabase, rewrite lib/db/"       |
| Claude        | `lib/llm/client.ts`, `chat.ts`, `outfit.ts`, `validate.ts`, `prompts/*`                                                                                     | **[Doc]** Every Claude call here; prompts in their own files; check replies against a schema |
| Shared types  | `lib/types.ts`                                                                                                                                              | Types used by more than one file **[Doc]** (file header)                                     |

`withDb` opens SQLite for one call and closes it, **read-only unless `isWritable`** is passed. **[Impl]** Only
`insertOutfit` writes, in one transaction with foreign keys on. Rationale **[Inferred]**: read pages can't change
data by accident.

### 2.5 Technologies worth knowing

| Technology                                            | What it does here                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Next.js `<Link>`**                                  | Moves between pages without a full reload: only the new page's content is fetched, and the layout (menu) stays. Used for the menu, tabs, tiles, stats rows and calendar days.                                                                                                                                                                                                             |
| **`searchParams` / URL state**                        | A page receives `?…` values as `searchParams` (a Promise in this Next version) and renders that view. See 2.2.                                                                                                                                                                                                                                                                            |
| **`cacheComponents` + `connection()` + `<Suspense>`** | With `cacheComponents` on, Next may render parts of a page ahead of time. `await connection()` says "this needs a real request" (fresh data), and `<Suspense>` shows a loading line meanwhile.                                                                                                                                                                                            |
| **`next/dynamic` with `ssr: false`**                  | `ChatLoader` loads the chat only in the browser, because it reads `localStorage` on first render.                                                                                                                                                                                                                                                                                         |
| **`useSyncExternalStore`**                            | React reads the chat store (`createChatStore`) and re-renders on change. Every change is saved to `localStorage` at once, so no `useEffect` is needed **[Doc]** (`lib/chatHistory.ts`). AGENTS.md avoids `useEffect`.                                                                                                                                                                     |
| **React `use()`**                                     | The item picker waits for the catalog promise with `use(loadCatalog())`. The promise never rejects and is reused, which `use()` needs **[Doc]** (`lib/catalog.ts`).                                                                                                                                                                                                                       |
| **Native `<dialog>`**                                 | The calendar's collage modal. `showModal()` gives Esc, focus trapping and the dimmed backdrop for free **[Doc]** (`CollageModal.tsx`).                                                                                                                                                                                                                                                    |
| **Structured LLM output**                             | Claude is asked to reply with JSON that matches a JSON Schema (`output_config.format: json_schema`, `askJson` in `lib/llm/client.ts`). The reply is still checked again with `schemaErrors` (`lib/llm/validate.ts`) before use. The pipeline gets the same result differently: it forces Claude to "call" a `save_tags` tool whose input schema is the tag format (`pipeline/tagger.py`). |
| **Server-side fallback beta**                         | Every web call sends `betas: ["server-side-fallback-2026-07-01"]` and `fallbacks: "default"`: if the model declines, the API retries on a fallback model **[Doc]** (`lib/llm/client.ts`).                                                                                                                                                                                                 |
| **ONNX Runtime + U²-Net**                             | ONNX is a file format for trained models. `onnxruntime-node` runs the U²-Net human-segmentation model (`web/.models/u2net_human_seg.onnx`) on the server's CPU to find the person in a photo. The photo never leaves the machine for this step **[Doc]** (`lib/cutout.ts`).                                                                                                               |
| **`sharp`**                                           | Fast image library (libvips). Resizes, rotates by EXIF, crops, converts to WebP/JPEG, and composes the collage.                                                                                                                                                                                                                                                                           |
| **`node:sqlite`**                                     | SQLite built into Node, used synchronously (`DatabaseSync`). No ORM.                                                                                                                                                                                                                                                                                                                      |

## 3. Capability architecture

One section per OpenSpec capability. What each must do is in `openspec/specs/<name>/spec.md`. This section says
how it is built.

### 3.1 App navigation (`app-navigation`)

```mermaid
flowchart LR
  layout["app/layout.tsx<br/>(every page)"] --> nav["NavBar (client)"]
  nav -->|usePathname| hl["highlight current link"]
  nav -->|"useState isOpen"| drawer["phone drawer + dimmed layer"]
  nav -->|"Link href"| pages["/  /wardrobe  /stats  /calendar"]
```

| File                        | Responsibility                                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/app/layout.tsx`        | Root layout: `NavBar` + `<main>` around every page; viewport with `viewportFit: "cover"` for notches |
| `src/components/NavBar.tsx` | The four links (`LINKS`), current-page highlight, phone top bar and slide-in drawer                  |

- **[Impl]** One component serves both layouts. CSS breakpoints (`md:`) show a sticky sidebar on a computer and a
  top bar + drawer on a phone. There is no JavaScript screen-size check.
- **[Impl]** "Current page" = `pathname === "/"` for Chat, `pathname.startsWith(href)` for the others.
- **[Impl]** Tapping a link or the dimmed layer closes the drawer (`handleCloseMenu`).
- Tech: `next/link`, `usePathname` (`next/navigation`), Tailwind breakpoints, `env(safe-area-inset-top)`.

### 3.2 Wardrobe browsing (`wardrobe-browsing`)

```mermaid
flowchart LR
  url["/wardrobe?category&subcategory"] --> W["Wardrobe.tsx (server)"]
  W --> items["listItems()"] & stats["wearStats()"]
  W --> group["groupItems() by tagged category"]
  W --> flat{"isFlatCategory()<br/>(folder has no subfolders?)"}
  flat -->|"yes, or subcategory chosen"| list["ItemList → ItemCard"]
  flat -->|no| tiles["SubcategoryTiles<br/>pickCovers() random"]
  list & tiles --> img["img → /api/photos/:id?w="]
```

| File                                                   | Responsibility                                                                                                                            |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/wardrobe/Wardrobe.tsx`                 | Reads the URL, loads items and wear stats, chooses tiles or list                                                                          |
| `src/lib/wardrobe.ts`                                  | `taxonomy()` (folders → categories), `groupItems()`, `isFlatCategory()`, `pickCovers()`, `photoUrl()`, `CATEGORY_ORDER`, `COLOR_FAMILIES` |
| `src/components/wardrobe/CategoryTabs.tsx`             | Tabs (links)                                                                                                                              |
| `src/components/wardrobe/SubcategoryTiles.tsx`         | One tile per subcategory with cover photo and count                                                                                       |
| `src/components/wardrobe/ItemList.tsx`, `ItemCard.tsx` | Heading with count, back link, cards with colour dots, warmth, wear line                                                                  |
| `src/lib/db/stats.ts`                                  | `wearStats()` (days worn, last worn)                                                                                                      |

- **[Impl]** Items are grouped by their **tagged** category (`items.category`), but "flat or not" and the tab order
  come from the **folder tree** (`taxonomy()`). Changed on 2026-12-07: "flat" used to be decided by the items,
  which hid the tiles when all items of a category were in one subfolder.
- **[Impl]** Cover photos are random on each visit (`pickCovers`, called after `connection()`).
- **[Impl]** No client JavaScript on this page: every tab, tile and back link is a `<Link>` to a new URL.
- Tech: server component, URL state, `next/link`, `sharp` photo route.

### 3.3 Wear stats (`wear-stats`)

```mermaid
flowchart LR
  url["/stats?period=week|month|year"] --> S["Stats.tsx (server)"]
  S --> start["periodStart(period)<br/>server clock"]
  start --> ws["wearStats(since) + wearStats() all time"]
  ws --> rows["wearRows()"]
  rows --> most["mostWorn(5)"] & least["spreadLeastWorn(5, taxonomy order)"]
  start --> days["daysLogged(since)"]
  most & least --> row["StatRow → Link to /wardrobe?…"]
```

| File                                                   | Responsibility                                                             |
| ------------------------------------------------------ | -------------------------------------------------------------------------- |
| `src/components/stats/Stats.tsx`                       | Period from the URL, summary line, both lists, "…and N more"               |
| `src/lib/dates.ts`                                     | `periodStart()` (Monday / 1st / Jan 1), `localDate()`, `shortDate()`       |
| `src/lib/stats.ts`                                     | `wearRows()`, `mostWorn()`, `spreadLeastWorn()` (pure, unit-tested)        |
| `src/lib/db/stats.ts`                                  | `wearStats(since)`, `daysLogged(since)` (SQL)                              |
| `src/components/stats/StatRow.tsx`, `StatsSection.tsx` | One ranked row (links to the Wardrobe); a titled list or its empty message |

- **[Impl]** SQL does the counting (`COUNT(DISTINCT worn_on)`); TypeScript does the ranking. The ranking functions
  take plain arrays, so they are tested without a database.
- **[Impl]** A row's "last worn" is all-time, not the period's: `wearRows` combines the period's counts with the
  all-time map.
- **[Doc]** "Today" and the period starts come from the server's clock and time zone (decided 2026-12-07;
  wear-stats spec).
- Tech: server component, URL state, `node:sqlite`.

### 3.4 Outfit calendar (`outfit-calendar`)

```mermaid
flowchart LR
  url["/calendar?month&day"] --> C["OutfitCalendar.tsx (server)"]
  C --> pm["parseMonth / parseDay"]
  pm --> q["listOutfitsBetween(first, last)"]
  q --> by["outfitsByDay()"]
  by --> grid["MonthGrid → DayCell<br/>(Link to ?day=…)"]
  by --> od{"openDay(): day has outfits?"}
  od -->|yes| modal["CollageModal (client)<br/>native dialog"]
  modal -->|"close: router.replace(month URL)"| url
```

| File                                                   | Responsibility                                                                                              |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `src/components/calendar/OutfitCalendar.tsx`           | Month from the URL, header with ‹ › links, grid, modal for `?day=`                                          |
| `src/lib/calendar.ts`                                  | `parseMonth`, `parseDay`, `shiftMonth`, `monthRange`, `monthGrid` (Monday first), `outfitsByDay`, `openDay` |
| `src/lib/db/outfits.ts`                                | `listOutfitsBetween(first, last)`                                                                           |
| `src/components/calendar/MonthGrid.tsx`, `DayCell.tsx` | The grid; one day with its photo and "+N"                                                                   |
| `src/components/calendar/CollageModal.tsx`             | The dialog                                                                                                  |

- **[Doc]** The open day is in the URL "so the back gesture closes it" (`OutfitCalendar.tsx`). Closing the dialog
  replaces the URL with the month's (`router.replace`, no new history entry).
- **[Impl]** The modal shows the collage, or the outfit photo if an outfit has no collage.
- Tech: server component, URL state, native `<dialog>` with a ref callback (`openAsModal`), `useRouter`.

### 3.5 Chat assistant (`chat-assistant`)

```mermaid
sequenceDiagram
  participant UI as Chat (client)
  participant A as useChatActions
  participant H as chatHistory store<br/>(localStorage)
  participant R as /api/chat
  participant L as lib/llm/chat.ts
  UI->>A: sendText(text)
  A->>H: add user message
  A->>R: POST {messages: apiMessages + text}
  R->>L: chat(messages)
  L->>L: Claude call (system prompt, effort low)<br/>loop only if Claude asks for a tool
  L-->>R: {text, messages}
  R-->>A: reply
  A->>H: setApiMessages(reply.messages), add reply
```

| File                                                                        | Responsibility                                                                                                                           |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/chat/ChatLoader.tsx`                                        | Loads the chat in the browser only (`dynamic(…, { ssr: false })`)                                                                        |
| `src/components/chat/Chat.tsx`, `ChatInput.tsx`, `Welcome.tsx`, `message/*` | Layout, input bar, empty-chat welcome, message views (Markdown)                                                                          |
| `src/components/chat/useChatActions.ts`                                     | Every chat action (send text, send photo, make collage) with its busy line; errors become red messages                                   |
| `src/components/chat/useChatHistory.ts`                                     | The store as React state (`useSyncExternalStore`)                                                                                        |
| `src/lib/chatHistory.ts`                                                    | The store: `messages` (what you see) and `apiMessages` (what Claude gets), saved under `closet-agent-chat-v2`; reads older saved formats |
| `src/lib/apiClient.ts`                                                      | `sendMessage`, `analyzeOutfitPhoto`, `finalizeOutfit`                                                                                    |
| `src/app/api/chat/route.ts`                                                 | Checks `messages`, maps Claude errors to a 502 with a readable message                                                                   |
| `src/lib/llm/chat.ts`, `prompts/chat.ts`                                    | The Claude call and its system prompt (which pages exist; decline off-topic requests)                                                    |

- **[Doc]** Two lists on purpose: what you see (photos, review cards, errors) differs from what Claude needs (plain
  text, photos summarised, errors left out) (`lib/chatHistory.ts`).
- **[Impl]** If a turn fails, `apiMessages` are not changed, so the next turn still sends a valid conversation.
- **[Impl]** 1 Claude call per message. `chat()` has a tool loop (`MAX_TOOL_ROUNDS = 5`), but `tools()` returns
  `[]`, so Claude never asks for a tool. **[Doc]** "Add a feature = add a tool definition to tools() and a case in
  runTool()" (`lib/llm/chat.ts`).
- **[Impl]** Staying on topic is done only by the system prompt; there is no code filter.
- Tech: `next/dynamic`, `useSyncExternalStore`, `localStorage`, `@anthropic-ai/sdk` (beta messages, effort `low`),
  `react-markdown`.

### 3.6 Outfit logging (`outfit-logging`)

Two requests with the user's review in between. Claude calls: at most **1 + N** to analyse (N = pieces found),
**0** to save. **[Impl]**

```mermaid
sequenceDiagram
  actor U as User
  participant C as Chat (useChatActions)
  participant A as /api/ootd
  participant O as lib/ootd.ts
  participant L as lib/llm/outfit.ts
  participant S as lib/storage.ts
  participant F as /api/ootd/finalize

  U->>C: attach photo, Send
  C->>C: shrinkPhoto: 1600 px upload, 360 px thumbnail
  C->>A: POST {image: base64}
  A->>O: analyzeOotd()
  O->>O: sharp: upright JPEG ≤ 1568 px
  O->>L: analyzeOutfit(): 1 Claude call
  alt not an outfit
    O-->>A: {isOutfit: false, message}
  else outfit with N pieces
    par each piece (in parallel)
      O->>O: candidatesFor(): ≤ 16 similar items
      O->>L: matchItem(): 1 Claude call (skipped if no candidates)
    end
    O->>O: each wardrobe item suggested at most once
    O->>S: saveDraft(photo, suggestions)
    O-->>A: {draftId, pieces}
  end
  A-->>C: review card (lib/review.ts)
  U->>C: confirm / change / remove / add (picker: GET /api/items)
  U->>C: Make collage
  C->>F: POST {draftId, itemIds, date: localDate()}
  F->>O: finalizeOotd()
  O->>S: loadDraft (missing → "expired")
  O->>O: cropToPerson() (ONNX), falls back to full photo
  O->>O: makeCollage(): photo left, items right
  O->>S: writeOutfitFiles, insertOutfit (one transaction), deleteDraft
  F-->>C: {text, collageUrl}
```

| File                                             | Responsibility                                                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `src/lib/ootd.ts`                                | `analyzeOotd()` and `finalizeOotd()`: the whole server flow                                                                          |
| `src/lib/llm/outfit.ts`, `prompts/outfit.ts`     | `analyzeOutfit()`, `matchItem()`, their JSON schemas and prompts                                                                     |
| `src/lib/matching.ts`                            | `candidatesFor()`: same subcategory (else category), main colour first, max 16 (`MAX_CANDIDATES`)                                    |
| `src/lib/cutout.ts`                              | `cropToPerson()`: U²-Net mask → bounding box + 6% margin; `null` if no clear person or no model                                      |
| `src/lib/collage.ts`                             | `collageLayout()`, `sortForCollage()` (clothes, then accessories, then shoes), `makeCollage()`                                       |
| `src/lib/storage.ts`                             | Drafts (`saveDraft`, `loadDraft`, `deleteDraft`; ids checked by `DRAFT_ID` regex), outfit files                                      |
| `src/lib/db/outfits.ts`                          | `insertOutfit()` in one transaction                                                                                                  |
| `src/lib/review.ts`                              | Review-card edits as pure functions (`newReview`, `confirmRow`, `changeRowItem`, `addRow`, `removeRow`, `rowsLeft`, `isReviewReady`) |
| `src/lib/catalog.ts`, `app/api/items/route.ts`   | Picker data, loaded once per page; `pickerItems()` puts suggestions first                                                            |
| `src/components/chat/review/*`                   | `OutfitReview` (card), `ReviewItem` (row), `ItemPicker` (bottom sheet), `ItemBrowser` (tabs + grid)                                  |
| `src/app/api/ootd/route.ts`, `finalize/route.ts` | Input checks (12 MB limit), reply text, date fallback to today                                                                       |

- **[Doc]** The photo is sent to Claude at ≤ 1568 px because "larger only costs tokens" (`lib/ootd.ts`).
- **[Doc]** The saved outfit's `tags` keep Claude's suggestions next to the final picks (`finalizeOotd` comment).
- **[Doc]** The person crop runs locally, so the photo is not sent anywhere for that step (`lib/cutout.ts`).
- **[Impl]** The saved outfit photo is the full (normalised) photo; only the collage uses the cropped one.
- **[Inferred]** At most 16 candidates per piece keeps each matching call's size and cost bounded.
- **[Impl]** The review card is stored inside its chat message, so it survives a reload; its `draftId` points to
  the draft on disk.
- Tech: `sharp`, `onnxruntime-node`, structured output (`askJson`), React `use()`, browser canvas (`shrinkPhoto`).

### 3.7 Wardrobe catalog (`wardrobe-catalog`)

```mermaid
flowchart LR
  photos["database/wardrobe/category/subcategory/*.png"] --> imp["import_wardrobe.py<br/>import_all()"]
  imp -->|new photos only| tag["tagger.py tag_image()<br/>Claude, forced save_tags tool"]
  tag --> ins["INSERT items<br/>(folder_* = truth, category = Claude)"]
  ins --> db[(closet.db)]
  vocab["vocab.py<br/>read_taxonomy(), colours, patterns, warmth"] --> tag
  labels["manual_labels.json<br/>(label_app.py, review_app.py)"] --> ev["evaluate.py<br/>cache: eval_runs/"]
  db --> web["web: listItems(), taxonomy()"]
```

| File                                                       | Responsibility                                                                                |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `pipeline/db.py`                                           | `SCHEMA` and `connect()`                                                                      |
| `pipeline/vocab.py`                                        | Folder tree → taxonomy (`read_taxonomy`), colour families, patterns, warmth scale             |
| `pipeline/tagger.py`                                       | `tag_image()`: one photo → tags (model `TAG_MODEL`, default `claude-haiku-5-5`)               |
| `pipeline/import_wardrobe.py`                              | `import_all()`: tag and insert photos not yet in the database; `report()`: accuracy vs folder |
| `pipeline/label_app.py`, `review_app.py`, `sync_labels.py` | Hand labels and their upkeep (Streamlit)                                                      |
| `pipeline/evaluate.py`                                     | Scores tags against hand labels; caches predictions in `eval_runs/`                           |
| `web/src/lib/wardrobe.ts`, `web/src/lib/db/items.ts`       | The web side: reads the folder tree and the `items` table                                     |

- **[Doc]** The folder is the true category; Claude's prediction is stored separately (`pipeline/db.py`).
- **[Doc]** Broad colour families; pattern only solid/patterned; warmth rated for the item worn alone
  (`pipeline/vocab.py`).
- **[Impl]** The web app never writes items. It uses the **tagged** `category`/`subcategory`, not `folder_*`.
- **[Impl]** Tag JSON is guaranteed by forcing a tool call (`tool_choice: save_tags`), then cleaned by `clean_tags()`.
- Tech: Python, `anthropic` SDK (tool use), SQLite, Streamlit.

## 4. Known limitations and open decisions

### Setup a fresh machine needs

| Need                                            | Where it comes from                                                                                                                           |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Node                                            | A local copy in `closet-agent/.tools/node` (not on the system PATH); `web/dev.sh` uses it **[Doc]** (`web/AGENTS.md`)                         |
| `ANTHROPIC_API_KEY`                             | `closet-agent/.env`, loaded by `web/next.config.ts` and shared with the pipeline **[Impl]**                                                   |
| Person model `web/.models/u2net_human_seg.onnx` | Present on this machine; git-ignored. **[Unknown]** How to get it on a new machine (not documented). Without it, collages use the full photo. |
| Python venv `closet-agent/.venv`                | For the pipeline and `npm run test:py` **[Impl]** (`package.json`)                                                                            |
| Git hooks                                       | One-time `git config core.hooksPath .githooks` **[Doc]** (root `AGENTS.md`)                                                                   |

### Limitations

- **[Impl]** One user, local only. No login on any page or API route. Not deployed (**[Doc]** Vercel "later").
- **[Impl]** Writes to the local disk (`database/outfits`, `web/.cache`, paths relative to `process.cwd()`).
  **[Inferred]** Needs storage changes before serverless hosting such as Vercel.
- **[Impl]** The chat agent has no tools; it can only point to pages.
- **[Impl]** The web app can't add, edit or delete items or outfits, and the chat always sends today's date.
- **[Impl]** Unsaved drafts are never deleted or expired. Proposed fix (not applied):
  `openspec/changes/expire-outfit-drafts/`.
- **[Impl]** The colour list exists twice (`COLOR_FAMILIES` in `web/src/lib/wardrobe.ts` and `pipeline/vocab.py`).
  The only check (`pipeline/tests/test_vocab.py`) compares the pipeline list with a hard-coded copy, so a change on
  the web side alone is not caught.
- **[Impl]** `app/calendar/page.tsx`'s header comment says the latest day opens by default with its items; the code
  only opens a day that is asked for, and shows collages only. The comment is out of date.
- **[Impl]** Tests (2026-12-08): Vitest unit and integration tests in `web/tests/` (115), Playwright e2e tests in
  `web/e2e/` (26, on fake data from `e2e/seed.mts` + `e2e/fixtures.mts`), pytest in `pipeline/tests/`. Gaps:
  `lib/llm/chat.ts` and `lib/cutout.ts` have no tests; e2e tests fake Claude's reply, so real Claude behaviour is
  only checked by the in-app recipes (they cost money); the eval covers item tagging only, not the outfit-photo
  prompts.

### Open decisions

| Question                                                                                                                | Where it is tracked                       |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Should unsaved photos expire? (24 hours proposed)                                                                       | `openspec/changes/expire-outfit-drafts/`  |
| Should the calendar open the latest day by default and show the items worn?                                             | `openspec/specs/outfit-calendar/spec.md`  |
| Is declining off-topic requests permanent? Fix the "open the menu" wording on desktop?                                  | `openspec/specs/chat-assistant/spec.md`   |
| Minimum tagging accuracy? Are the Streamlit apps (`app.py`, `chat_page.py`, `wardrobe_page.py`, `agent.py`) still used? | `openspec/specs/wardrobe-catalog/spec.md` |
| What exactly is "Stage 1"? The repo does not define it.                                                                 | **[Unknown]**                             |
| Are the two **[Inferred]** reasons above (16 candidates, read-only database) the real ones?                             | **[Unknown]**                             |

**Decided:** "today" and the location come from the server (its clock, time zone and settings), 2026-12-07
(`openspec/config.yaml`, wear-stats and outfit-calendar specs).

Verification results and older defects: `docs/baseline-verification.md`.
