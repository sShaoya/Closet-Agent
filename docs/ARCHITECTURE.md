# Closet Agent architecture (Stage 1)

> Closet Agent, Stage 1 (code as on `main` @ `64a7ad9`). How the parts fit together.
> Paths are relative to `closet-agent/` unless they start with `docs/` or `.claude/`.
> Rules for changing the code live in `AGENTS.md` (repo-wide) and `closet-agent/web/AGENTS.md` (the app); user-visible behaviour per feature lives in
> `.claude/skills/verify-closet-agent/features/`.
>
> Labels: **[Impl]** current implementation (read in code) · **[Doc]** decision written down in the repo (source given) ·
> **[Inferred]** rationale inferred from the code, not written down · **[Unknown]** not confirmed.

## 1. System overview

Closet Agent is a single-user wardrobe assistant. **[Impl]** Two programs share one data folder:

- `web/` — Next.js App Router app (TypeScript, React 19). Chat with Claude, log an outfit from a photo, browse the
  wardrobe, see wear stats and an outfit calendar. Runs locally (`./dev.sh`, port 3000).
- `pipeline/` — Python scripts that **create** the wardrobe: tag item photos with Claude, import them into SQLite,
  hand-label photos, and evaluate tagging accuracy.
- `database/` — the shared data: `closet.db` (SQLite), `wardrobe/<category>/<subcategory>/*.png` (item photos),
  `outfits/` (saved outfit photos, collages, drafts). Git-ignored (personal data).

```mermaid
flowchart LR
  user([User on phone / desktop browser])
  subgraph web["web/ (Next.js, Node)"]
    pages["Pages (server components)\n/ /wardrobe /stats /calendar"]
    chatui["Chat UI (client)\ncomponents/chat/*"]
    api["API routes\napp/api/*"]
    lib["lib/ (business logic)"]
    db["lib/db/ (all SQL)"]
    llm["lib/llm/ (all Claude calls)"]
end
  subgraph pipeline["pipeline/ (Python)"]
    tagger["tagger.py + import_wardrobe.py"]
    labels["label_app.py / review_app.py\nevaluate.py"]
  end
  data[("database/\ncloset.db + photos")]
  claude[[Claude API]]
  ls[(Browser localStorage\nchat history)]

  user --> pages & chatui
  chatui -->|fetch| api
  chatui <--> ls
  pages --> lib
  api --> lib
  lib --> db & llm
  db --> data
  lib -->|photo files| data
  llm --> claude
  tagger --> claude
  tagger -->|INSERT items| data
  labels --> data
```

## 2. Components and boundaries

### web/ — layers

| Layer        | Files                                                                                                                                                       | Responsibility                                                  | Boundary                                                                                                            |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Pages        | `app/page.tsx`, `app/{wardrobe,stats,calendar}/page.tsx`, `app/layout.tsx`                                                                                  | Route entry; wrap a server component in `<Suspense>`            | **[Doc]** prefer Server Components (AGENTS.md)                                                                      |
| Server UI    | `components/wardrobe/Wardrobe.tsx`, `components/stats/Stats.tsx`, `components/calendar/OutfitCalendar.tsx`                                                  | Read DB through `lib/` at request time (`connection()`), render | Never run SQL directly **[Doc]**                                                                                    |
| Client UI    | `components/chat/*` (`Chat`, `ChatInput`, `review/*`), `components/NavBar.tsx`                                                                              | Chat, review card, menu                                         | Chat is client-only: `ChatLoader` uses `dynamic(..., { ssr: false })` because history is in localStorage **[Impl]** |
| Client logic | `components/chat/useChatActions.ts`, `useChatHistory.ts`, `lib/apiClient.ts`, `lib/chatHistory.ts`, `lib/review.ts`, `lib/catalog.ts`, `lib/shrinkPhoto.ts` | Chat flows, history store, review-card edits, API calls         | Talks to the server only through `/api/*`                                                                           |
| API routes   | `app/api/chat`, `api/ootd`, `api/ootd/finalize`, `api/items`, `api/photos/[id]`, `api/outfits/[id]/{photo,collage}`                                         | Validate input, call `lib/`, map errors to HTTP                 | Thin; logic stays in `lib/`                                                                                         |
| Domain logic | `lib/ootd.ts`, `lib/matching.ts`, `lib/collage.ts`, `lib/cutout.ts`, `lib/wardrobe.ts`, `lib/stats.ts`, `lib/calendar.ts`, `lib/dates.ts`                   | Outfit flow, matching, images, grouping, stats, calendar        | Pure where possible (most are unit-tested)                                                                          |
| Storage      | `lib/storage.ts`, `lib/photos.ts`, `lib/paths.ts`                                                                                                           | Photo files, drafts, resized-photo cache, data paths            | `paths.ts` is the only place that knows where data lives (`CLOSET_DATA_DIR`)                                        |
| DB           | `lib/db/connection.ts` (`withDb`), `items.ts`, `outfits.ts`, `stats.ts`                                                                                     | All SQL, parameterized                                          | **[Doc]** "When moving to Supabase, rewrite lib/db/; nothing outside it runs SQL" (`connection.ts`)                 |
| LLM          | `lib/llm/client.ts` (`claude`, `askJson`, `parseJsonReply`, `describeLlmError`), `chat.ts`, `outfit.ts`, `validate.ts`, `prompts/*`                         | Every Claude call; schema-checked JSON                          | **[Doc]** AGENTS.md "LLM calls"                                                                                     |
| Shared types | `lib/types.ts`                                                                                                                                              | Types used across server and browser                            | **[Doc]** AGENTS.md                                                                                                 |

### pipeline/ — scripts **[Impl]**

| File                                                     | Responsibility                                                                                                                                                                                            |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `db.py`                                                  | `SCHEMA` (the only schema; web tests read it too) and `connect()`                                                                                                                                         |
| `vocab.py`                                               | Taxonomy from the folder tree (`read_taxonomy`), colour families, patterns, warmth scale                                                                                                                  |
| `tagger.py`                                              | `tag_image()`: one photo → structured tags via Claude (`TAG_MODEL`, default `claude-haiku-5-5`)                                                                                                           |
| `import_wardrobe.py`                                     | `import_all()`: tag and insert new photos; `report()`: accuracy vs folder                                                                                                                                 |
| `label_app.py`, `review_app.py`, `sync_labels.py`        | Hand labels (`manual_labels.json`) and their upkeep (Streamlit)                                                                                                                                           |
| `evaluate.py`                                            | Score tags vs hand labels; cache in `eval_runs/`                                                                                                                                                          |
| `app.py`, `chat_page.py`, `wardrobe_page.py`, `agent.py` | Streamlit chat + wardrobe app with a `show_wardrobe` tool. **[Unknown]** whether still used; **[Inferred]** an earlier prototype that `web/` replaced (not referenced by web code or AGENTS.md commands). |

## 3. Dependencies between components

```mermaid
flowchart TD
  ChatUI["components/chat/*"] --> useChatActions --> apiClient["lib/apiClient.ts"]
  useChatActions --> useChatHistory --> chatHistory["lib/chatHistory.ts"]
  ChatUI --> review["lib/review.ts"] & catalog["lib/catalog.ts"]
  apiClient -->|/api/chat| chatRoute["api/chat"] --> llmChat["lib/llm/chat.ts"]
  apiClient -->|/api/ootd| ootdRoute["api/ootd"] --> ootd["lib/ootd.ts"]
  apiClient -->|/api/ootd/finalize| finRoute["api/ootd/finalize"] --> ootd
  catalog -->|/api/items| itemsRoute["api/items"]
  ootd --> llmOutfit["lib/llm/outfit.ts"] & matching["lib/matching.ts"] & collage["lib/collage.ts"] & cutout["lib/cutout.ts"] & storage["lib/storage.ts"] & dbItems["lib/db/items.ts"] & dbOutfits["lib/db/outfits.ts"]
  llmOutfit --> client["lib/llm/client.ts"] & photos["lib/photos.ts"]
  llmChat --> client
  client --> validate["lib/llm/validate.ts"]
  Wardrobe["Wardrobe.tsx"] --> dbItems & dbStats["lib/db/stats.ts"] & wardrobe["lib/wardrobe.ts"]
  Stats["Stats.tsx"] --> dbItems & dbStats & stats["lib/stats.ts"]
  Calendar["OutfitCalendar.tsx"] --> dbOutfits & calendar["lib/calendar.ts"]
  dbItems & dbOutfits & dbStats --> conn["lib/db/connection.ts"] --> paths["lib/paths.ts"]
  storage & photos --> paths
```

External packages **[Impl]** (`web/package.json`): `next` 16.4.6, `react` 19.3, `@anthropic-ai/sdk`, `sharp`
(resize, collage), `onnxruntime-node` (person crop), `react-markdown`, `lucide-react`; SQLite via built-in `node:sqlite`.
Cross-program dependency: `web/` depends on `pipeline/` for the schema (`pipeline/db.py`), the data it imports,
and the vocabulary its tags use. **[Impl]** The web side keeps its own copy of the colour list
(`COLOR_FAMILIES` in `lib/wardrobe.ts`, "same list as pipeline/vocab.py"). Only a partial check exists:
`pipeline/tests/test_vocab.py::test_vocabulary_matches_the_web_app` compares the pipeline list with a hard-coded copy;
it does not read `lib/wardrobe.ts`, so a change on the web side alone is not caught.

## 4. Main workflows

### 4.1 Log an outfit photo (2 requests, user review in between)

LLM calls per photo: **1 + N** (1 analysis + 1 match per detected piece, run in parallel). Finalize: **0**. **[Impl]**

```mermaid
sequenceDiagram
  actor U as User
  participant C as Chat UI (useChatActions)
  participant A as /api/ootd
  participant O as lib/ootd.ts
  participant L as lib/llm/outfit.ts
  participant S as lib/storage.ts
  participant F as /api/ootd/finalize
  participant DB as lib/db/outfits.ts

  U->>C: attach photo + Send
  C->>C: shrinkPhoto (1600px upload, 360px thumb)
  C->>A: POST {image: base64}
  A->>O: analyzeOotd(buffer)
  O->>O: sharp: rotate, ≤1568px JPEG
  O->>L: analyzeOutfit(photo, wardrobeTypes)
  L-->>O: is_outfit_photo, items[]
  alt not an outfit
    O-->>A: {isOutfit:false, message}
  else outfit
    loop each worn piece (parallel)
      O->>O: candidatesFor() ≤16 same-subcategory items
      O->>L: matchItem(photo, piece, candidates)
    end
    O->>S: saveDraft(photo, meta)
    O-->>A: {draftId, pieces}
  end
  A-->>C: AnalyzeResponse → review card
  U->>C: confirm / change / remove / add (lib/review.ts, GET /api/items for picker)
  U->>C: Make collage
  C->>F: POST {draftId, itemIds, date: localDate()}
  F->>O: finalizeOotd()
  O->>S: loadDraft
  O->>O: cropToPerson (local U²-Net) → makeCollage
  O->>S: writeOutfitFiles
  O->>DB: insertOutfit (transaction)
  O->>S: deleteDraft
  F-->>C: {text, collageUrl}
  C->>C: show collage; append summary to apiMessages
```

### 4.2 Chat turn

LLM calls per message: **1** (loop allows up to `MAX_TOOL_ROUNDS = 5`, but `tools()` returns `[]`). **[Impl]**
`useChatActions.sendText` → `apiClient.sendMessage` → `POST /api/chat {messages}` → `lib/llm/chat.ts chat()` →
`{text, messages}`; the browser stores the returned `messages` as `apiMessages` for the next turn.
On error, `apiMessages` stay unchanged and a red message is shown (`history.addError`). **[Impl]**

### 4.3 Read pages (no LLM calls) **[Impl]**

- `/wardrobe?category&subcategory`: `listItems()` + `wearStats()` → `groupItems()` → tabs / tiles / cards.
- `/stats?period=week|month|year`: `wearStats(periodStart(period))` + all-time → `wearRows`, `mostWorn`, `spreadLeastWorn`.
- `/calendar?month&day`: `listOutfitsBetween(monthRange)` → `monthGrid`, `outfitsByDay`, `openDay` → modal of collages.
- Photos: `/api/photos/:id?w=` and `/api/outfits/:id/photo?w=` → `resizedImage()` (WebP cache in `web/.cache/photos`,
  widths snapped to 160/320/480/800/1200); `/api/outfits/:id/collage` serves the JPEG.

### 4.4 Building the wardrobe (pipeline, offline) **[Impl]**

Photos placed in `database/wardrobe/<category>/<subcategory>/` → `import_wardrobe.py` → `tag_image()` per new
photo → `INSERT INTO items` (folder category kept as ground truth, model's prediction as `category`).
Hand labels → `evaluate.py` scores tagging.

## 5. Data model, data flow, state

```mermaid
erDiagram
  items ||--o{ outfit_items : "worn in"
  outfits ||--o{ outfit_items : "contains"
  items {
    int id PK
    text image_path "unique, relative to database/"
    text folder_category "ground truth (folder)"
    text folder_subcategory
    text category "model prediction"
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

- **[Impl]** Schema: `SCHEMA` in `pipeline/db.py`; no migrations (**[Doc]** AGENTS.md). Web reads `category` /
  `subcategory` (the model's), not `folder_*` (`lib/db/items.ts`).
- **[Impl]** Wear stats are derived, never stored: `COUNT(DISTINCT worn_on)` and `MAX(worn_on)` per item (`lib/db/stats.ts`).
- **[Impl]** Taxonomy is read from the folder tree at request time (`taxonomy()` in `lib/wardrobe.ts`), not from the DB.
- **[Impl]** `withDb` opens SQLite per call, **read-only by default**; writes pass `isWritable` (`insertOutfit`, in one transaction with `foreign_keys = ON`).
- **[Impl]** Files: originals never modified; outfit photo saved as the normalised original, collage uses the
  person-cropped copy (`finalizeOotd`). Drafts: `database/outfits/drafts/<id>.{jpg,json}`; ids validated by regex
  before forming a path (`DRAFT_ID` in `lib/storage.ts`).

State **[Impl]**:

| State                                                                | Where                                                                                       | Lifetime                     |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------- |
| Wardrobe, outfits                                                    | SQLite + files in `database/`                                                               | permanent                    |
| Outfit draft (photo + Claude's suggestions)                          | `database/outfits/drafts/`                                                                  | until finalize               |
| Chat: `messages` (what you see) and `apiMessages` (what Claude gets) | browser localStorage `closet-agent-chat-v2`, via `createChatStore` + `useSyncExternalStore` | until New chat / cleared     |
| Review card edits                                                    | inside the chat message (`attachment.review`)                                               | with the chat                |
| Picker catalog                                                       | in-memory promise cache (`loadCatalog`)                                                     | page load                    |
| Resized photos                                                       | `web/.cache/photos/*.webp`                                                                  | rebuilt if original is newer |
| Server-side session                                                  | none                                                                                        | —                            |

## 6. External integrations

| Integration               | Used by                                                       | Details                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude API (Anthropic)    | `web/src/lib/llm/client.ts`; `pipeline/tagger.py`, `agent.py` | **[Impl]** Web model `CHAT_MODEL` / `OOTD_MODEL` env, default `claude-opus-5-5`; beta `server-side-fallback-2026-07-01` with `fallbacks: "default"`; structured outputs (`output_config.format: json_schema`) for the photo flow; effort `low` (chat) / `medium` (photo). Pipeline: `TAG_MODEL`, default `claude-haiku-5-5`. Key: `ANTHROPIC_API_KEY` in `closet-agent/.env` (loaded by `next.config.ts`). |
| U²-Net human segmentation | `lib/cutout.ts`                                               | **[Impl]** Local ONNX model `web/.models/u2net_human_seg.onnx` via `onnxruntime-node`; **[Doc]** "the photo isn't sent anywhere for this step" (file header). **[Unknown]** How the model file is obtained on a fresh checkout (not documented; `.models/` is git-ignored).                                                                                                                                |
| Browser localStorage      | `lib/chatHistory.ts`                                          | Chat history only.                                                                                                                                                                                                                                                                                                                                                                                         |
| None else                 | —                                                             | No auth provider, analytics, weather or hosting integration in Stage 1.                                                                                                                                                                                                                                                                                                                                    |

## 7. Architectural decisions and constraints

| Decision / constraint                                                                               | Status                                                                | Source                                                                       |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| All SQL in `lib/db/`; parameterized only                                                            | [Doc]                                                                 | AGENTS.md                                                                    |
| All Claude calls in `lib/llm/`; prompts in `lib/llm/prompts/`; validate LLM output against a schema | [Doc]                                                                 | AGENTS.md                                                                    |
| SQLite now, Supabase later; only `lib/db/` changes then                                             | [Doc]                                                                 | AGENTS.md, `lib/db/connection.ts`                                            |
| Schema lives in `pipeline/db.py`; changes go in a new migration (none yet)                          | [Doc]                                                                 | AGENTS.md                                                                    |
| Server Components preferred; no `useEffect`; `useRef` only for listed cases                         | [Doc]                                                                 | AGENTS.md                                                                    |
| Chat history in the browser; server is stateless                                                    | [Doc]                                                                 | `api/chat/route.ts` ("no server-side session to lose"), `lib/chatHistory.ts` |
| Two chat lists: what you see vs what Claude gets                                                    | [Doc]                                                                 | `lib/chatHistory.ts` header ("kept separately on purpose")                   |
| Outfit flow split in two requests with a user review between                                        | [Doc]                                                                 | `lib/ootd.ts` header                                                         |
| Person crop runs locally                                                                            | [Doc]                                                                 | `lib/cutout.ts` header                                                       |
| Photo normalised to ≤1568 px before Claude ("larger only costs tokens")                             | [Doc]                                                                 | `lib/ootd.ts`                                                                |
| Folder = ground-truth category; model prediction stored separately                                  | [Doc]                                                                 | `pipeline/db.py` comments                                                    |
| Broad colour families; only solid/patterned; warmth rated "worn alone"                              | [Doc]                                                                 | `pipeline/vocab.py`                                                          |
| Keep Claude calls few; state calls per action in designs; location fixed to Vancouver               | [Doc]                                                                 | `openspec/config.yaml` (applies to future changes)                           |
| Personal data stays out of git                                                                      | [Doc]                                                                 | `closet-agent/.gitignore`                                                    |
| Matching compares ≤16 same-subcategory candidates, colour-ranked                                    | [Impl]; rationale [Inferred]: bounds tokens per match call            | `lib/matching.ts`                                                            |
| One wardrobe item matched to at most one worn piece                                                 | [Impl]                                                                | `analyzeOotd` (`seen` set)                                                   |
| DB opened read-only unless writing                                                                  | [Impl]; rationale [Inferred]: avoid accidental writes from read pages | `withDb`                                                                     |
| Outfit `tags` keep Claude's suggestions next to the final picks                                     | [Doc]                                                                 | `finalizeOotd` comment                                                       |

## 8. Known limitations and unresolved issues

- [Impl] Single user, local only; no authentication on any API route; not deployed (**[Doc]** Vercel "later").
- [Impl] Writes to the local filesystem (`database/outfits`, `web/.cache`, `process.cwd()`-relative paths).
  **[Inferred]** Not compatible with serverless hosting as-is; needs storage changes before Vercel.
- [Impl] Chat agent has no tools (`tools()` returns `[]`); it can only point to pages.
- [Impl] Outfits are saved for the browser's today (`localDate()`); no way to pick another date, edit or delete
  an outfit, or add/edit wardrobe items in the web app (items come only from `import_wardrobe.py`).
- [Impl] Abandoned drafts are never cleaned up: nothing deletes a draft except a successful finalize, and nothing
  expires them, although the user message says "This outfit photo has expired".
- [Impl] Calendar page header comment (`app/calendar/page.tsx`) says the month's latest day opens by default with its
  items; the code (`openDay`) only opens a day that is asked for and the modal shows collages only. Comment is stale.
- [Impl] Web colour list duplicates `pipeline/vocab.py`; the only drift check (`test_vocab.py`) compares against a
  hard-coded copy, not the web file.
- [Impl] Verify recipes are partly stale: "205 items" (DB has 183), script path under `~/Desktop/Closet-Agent`,
  `navigation.md` omits Calendar.
- [Impl] Test gaps: no unit tests for `lib/ootd.ts` analysis path, `lib/llm/chat.ts`, `lib/cutout.ts`,
  `lib/shrinkPhoto.ts`, API routes, components/hooks. The eval covers tagging only, not the outfit-photo prompts.
- [Unknown] Status of the Streamlit app in `pipeline/` (`app.py` etc.).
- [Unknown] How `u2net_human_seg.onnx` is installed on a fresh machine.
- [Unknown] That "Stage 1" means the code on `main` @ `64a7ad9`: the repo doesn't define Stage 1.
- [Unknown] Whether the two [Inferred] rationales in section 7 (16 candidates, read-only DB) are the real reasons.
- [Unknown] Whether the server clock's time zone matters: "today" comes from the server (MST on the dev machine),
  while `openspec/config.yaml` fixes the location to Vancouver (Pacific time).

Pytest: 13/13 passed on 2026-12-04. Verification results and open defects: `docs/baseline-verification.md`.
