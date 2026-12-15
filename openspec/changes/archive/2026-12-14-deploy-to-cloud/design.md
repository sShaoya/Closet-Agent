# Design

## Context

Today Closet Agent only runs on the user's Mac (`./dev.sh`, http://127.0.0.1:3000). The user wants to use it from
their phone, anywhere, without the Mac being on, and keep the cost as low as possible.

What exists today:

- **Database:** SQLite file `closet-agent/database/closet.db` (183 items, 6 outfits). Web code opens it with
  `node:sqlite` (sync API) in `web/src/lib/db/connection.ts` (`withDb`); all SQL is in `web/src/lib/db/`◊
  (`items.ts`, `outfits.ts`, `stats.ts`, about 140 lines). The schema is `SCHEMA` in `pipeline/db.py`.
- **Files:** everything is on local disk under `DATA_DIR` (`web/src/lib/paths.ts`): wardrobe photos (202 files,
  308 MB, 34 over 2 MB), outfit photos + collages, outfit drafts (`outfits/drafts/`, 24 h expiry), recommendation
  collages. Reads/writes are in `lib/storage.ts`, `lib/photos.ts` (resized WebP cache in `web/.cache/photos`),
  `api/outfits/[id]/collage/route.ts` and `api/recommendations/[file]/route.ts`.
- **Cut-out model:** `web/.models/u2net_human_seg.onnx` (176 MB, git-ignored; replaced by `u2netp.onnx`, 4.6 MB, during
  this change: the big model needs about 1.8 GB per run, more than the 1 GB container), run with `onnxruntime-node`; `sharp`
  for images. Both are native modules.
- **Python pipeline** (Mac only): `import_wardrobe.py` tags new photos with Claude and inserts them with
  `pipeline/db.py` into SQLite. `vocab.py` holds `DATA_DIR` / `DB_PATH`.
- **No login:** anyone who can reach the server can use it (and spend Claude API money).
- **Tooling:** no Docker or Azure CLI on the Mac. The GitHub repo `sShaoya/Closet-Agent` is **public** (GitHub
  Actions minutes are free).
- Chat history is in the browser's `localStorage` (`lib/chatHistory.ts`); it stays there.

## Goals / Non-Goals

**Goals**

- Open the app on the phone (any network), sign in once, and use every page that works today: chat, outfit photo
  logging, recommendations, Wardrobe, Stats, Calendar.
- The cloud is the only copy of the data: Supabase Postgres for records, Supabase Storage for photos.
- Adding clothes stays on the Mac: `import_wardrobe.py` writes to Supabase.
- Hosting cost close to $0 per month for one user (Claude API cost unchanged).
- Deploy by pushing to GitHub; no Docker or Azure CLI needed on the Mac for day-to-day deploys.
- Local dev, unit tests, e2e tests and the verify skill keep working offline, never touching the cloud data.

**Non-Goals**

- Adding clothes from the phone (no upload-and-tag feature).
- More than one user; sign-up; password reset flows beyond what Supabase gives for free.
- Phone-specific layout redesign or an installable app (PWA). Layout problems found during verification are
  reported, not fixed here.
- Moving the hand labels / eval data (`manual_labels.json`, eval caches): they stay local and keep using the
  original photos in `database/wardrobe/`.
- The old Python UI scripts (`agent.py`, `wardrobe_page.py`, `chat_page.py`): left as they are, reading the local
  SQLite snapshot.

**Anti-goals** (would make it a failure even if it works)

- Anyone without the password can read the wardrobe or trigger a Claude call.
- A surprise bill: an always-on replica, a paid container registry, paid log ingestion, or Supabase over its free
  limits.
- Losing or changing data during the move (`closet.db` and the original photos are only read, never changed).
- Tests or verification writing to the real cloud data.

## Approaches

The user chose the stack: Azure Container Apps (Docker), Supabase Postgres, Storage and Auth, the existing Claude
API. Then two ways to handle the data:

| Approach                                                                                    | Trade-off                                                                                    |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **A. Cloud is the only copy: one-time move, then the app and the pipeline use Supabase** ✅ | One source of truth; the pipeline needs internet + keys; local tests need a Postgres         |
| B. Mac stays the main copy, a sync script pushes it to Supabase                             | Pipeline barely changes, but two copies drift (outfits saved on the phone aren't on the Mac) |

Dropped: SQLite on an Azure file share (SQLite locking is unreliable on network shares; drops the chosen stack);
Vercel (no disk for the cut-out model and photo cache, the reason the user chose a container).

The user picked **A**.

## How it fits together

```mermaid
flowchart LR
  Phone["Phone browser"] -->|HTTPS + session cookie| ACA["Azure Container Apps<br/>Next.js container<br/>(scale to zero)"]
  ACA -->|SQL via pooler| PG[("Supabase Postgres")]
  ACA -->|private bucket| ST[("Supabase Storage")]
  ACA -->|check session| AUTH["Supabase Auth"]
  ACA --> CL["Claude API"]
  Mac["Mac: import_wardrobe.py"] -->|insert items| PG
  Mac -->|upload shrunk photos| ST
  GH["GitHub Actions"] -->|build image, push to GHCR,<br/>update app| ACA
```

## Decisions

### 1. Database: Postgres everywhere, one small query layer

- **Cloud:** Supabase Postgres, reached through Supabase's **transaction pooler** (IPv4, port 6543; the direct
  connection is IPv6-only). Driver: `postgres` (npm), with prepared statements off (the pooler needs that).
- **Local dev, unit tests, e2e and verify:** **PGlite** (Postgres compiled to WebAssembly, runs inside Node, no
  Docker). Data folder under `DATA_DIR`, so the existing "copy of the data" pattern keeps working.
- `lib/db/connection.ts` picks the driver: `DATABASE_URL` set → `postgres`; not set → PGlite. Both sit behind one
  `query(sql, params)` that returns rows, so `items.ts`, `outfits.ts`, `stats.ts` don't know which one runs.
- `node:sqlite` is sync; Postgres is async. Every function in `lib/db/` becomes `async`, and their callers
  (`lib/` and API routes) add `await`. SQL changes: `?` → `$1`, `last_insert_rowid` → `RETURNING id`, any
  SQLite-only functions (date functions) rewritten.
- **Schema:** one Postgres file, `closet-agent/pipeline/schema.sql`, same three tables and indexes. It is used by
  Python (`db.py`), by the web tests (PGlite) and applied once to Supabase. Columns keep their current types
  (`tags` stays JSON in `TEXT`, `worn_on` stays `'YYYY-MM-DD'` text) to keep the change small. _(Builder's call
  if `jsonb` / `date` turn out simpler.)_
- **Row Level Security** is turned on for all three tables with no policies. The server connects as the database
  owner and isn't affected; Supabase's public REST API, reachable with the public key, then returns nothing.

### 2. Files: one storage module, two backends

- `lib/storage.ts` gets a small interface: `getFile(key)`, `putFile(key, bytes, contentType)`, `deleteFile(key)`,
  `listFiles(prefix)` (for draft clean-up). Keys are the same relative paths as today (`wardrobe/shoes/x.png`,
  `outfits/2026-12-01-abc.jpg`, `outfits/drafts/<id>.jpg`, `recommendations/<name>.jpg`).
- Backend chosen by env: `SUPABASE_URL` set → Supabase Storage, one **private** bucket `closet`, server uses the
  service-role key; not set → local folder `DATA_DIR` (today's behaviour).
- **Drafts and recommendation collages also go to Storage**, not the container disk: the container stops when idle
  (scale to zero), and a draft would vanish while the user is still reviewing. Draft age comes from a `createdAt`
  saved in the draft's JSON instead of the file's modified time.
- `lib/photos.ts` keeps its resized-WebP cache on the container's local disk. It's lost on each cold start and
  rebuilt on demand; that's fine.

### 3. Store smaller wardrobe photos in the cloud

Supabase's free plan gives 1 GB storage and 5 GB download per month. The 308 MB of originals would be re-downloaded
on every cold start (the resize cache is empty), which could hit the download limit in a few weeks.

- The cloud keeps each wardrobe photo as a **WebP, at most 1200 px**, with transparency kept (the app never shows or
  sends anything bigger: `PHOTO_WIDTHS` tops out at 1200, Claude gets 480). Expected size about 30–40 MB total.
- The **storage key stays the item's `image_path`** (e.g. `wardrobe/shoes/x.png`) even though the bytes are WebP,
  so `items.image_path`, the hand labels and the eval caches don't change. `sharp` reads the real format from the
  bytes.
- Originals stay on the Mac in `database/wardrobe/` (the pipeline's input and the eval's photos).
- Outfit photos are already shrunk in the browser (`shrinkPhoto`), so they are stored as they are.

### 4. Sign-in: Supabase Auth, one user

- Email + password. Sign-ups turned off in the Supabase dashboard; the user's account is created there once.
- A `/login` page (email, password, sign in). Session in a cookie with `@supabase/ssr`.
- Next.js 16 `proxy.ts` (what used to be middleware; see `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`)
  checks the session on **every** request except `/login` and static files. No session: pages redirect to
  `/login`, `/api/*` returns 401. Each API route also checks the session itself (the proxy is not the only lock,
  as the Next.js auth guide advises).
- A sign-out item in the menu.
- **Local dev and tests:** auth is off without the cloud flag, so `./dev.sh`, e2e and verify work as today. The
  container sets `CLOSET_CLOUD=1` and refuses to start without the Supabase settings, so the cloud can't run
  unprotected by mistake (decision 9).

### 5. Container and hosting

- **Dockerfile** in `closet-agent/web/`: Next.js `output: "standalone"`, Node 24 slim base, `TZ=America/Vancouver`
  (the app takes "today" from the server clock). The cut-out model is downloaded during the build from the rembg
  GitHub release (pinned URL + SHA-256 check), since it isn't in git.
- **Azure Container Apps, Consumption plan:** 0.5 vCPU / 1 GiB, **min replicas 0**, max 1. The monthly free grant
  (180,000 vCPU-seconds, 360,000 GiB-seconds) covers about 100 hours of active use per month at this size. Cost:
  the first open after idle time waits for a cold start (expected 10–30 s; measured during verification).
- **Logs:** the Container Apps environment's log destination is set to none, or to Azure Monitor with a daily cap,
  so Log Analytics ingestion can't bill. _(Builder's call; the setup doc must say which.)_
- **Registry:** GitHub Container Registry, public image (the repo is already public; the image has no data or
  secrets), so Azure needs no registry password. Not Azure Container Registry (about $5 per month).
- **Secrets** are set once in the Container App (Azure portal), never in the image or in git:
  `ANTHROPIC_API_KEY`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

### 6. Deploy: GitHub Actions

- A workflow runs on a manual trigger (and optionally on push to `main`): build the image, push it to GHCR, update
  the Container App to the new image. Azure login uses OIDC (federated credential, no stored Azure password).
- One-time Azure + Supabase setup is a step-by-step doc (`closet-agent/DEPLOY.md`): create resources in the portal,
  set the secrets, create the user, run the schema, run the data move. Written for someone who hasn't used Azure
  Container Apps before.

### 7. The one-time move

`pipeline/migrate_to_supabase.py` (Python, run once on the Mac):

1. Refuses to run if the cloud tables already have rows.
2. Reads `closet.db` read-only; inserts items, outfits and outfit_items **keeping their ids**; then resets the id
   sequences.
3. Uploads each wardrobe photo shrunk (decision 3) and each outfit photo/collage as-is.
4. Prints counts (rows and files) on both sides so the user can compare. Drafts and recommendation collages aren't
   moved (temporary).

`closet.db` and `database/` are never changed. After the move, the app and the pipeline use the cloud;
`database/` becomes a frozen snapshot used by dev, tests and verify.

### 8. Pipeline after the move

- `pipeline/db.py` switches to Postgres with `psycopg` when `DATABASE_URL` is in `closet-agent/.env.cloud` (decision 9). Same
  functions (`connect`, `item_exists`, `insert_item`, `list_items`), `?` → `%s`.
- `import_wardrobe.py`, after tagging a new photo, uploads its shrunk copy to Storage (HTTP with `httpx`, already
  installed with the `anthropic` package) before inserting the row; if the upload fails, the row isn't inserted.
- `sync_labels.py` keeps its job; moving a photo between folders now also means updating the item's `image_path`
  in Supabase and its Storage key. _(Builder's call: a small helper, or a documented manual step.)_
- Python tests must not reach Supabase. _(Builder's call how: e.g. a local Postgres from PGlite's socket server, or
  testing the SQL-building parts only.)_

### 9. Which data a run uses: local by default, cloud only when asked

`web/next.config.ts` already loads `closet-agent/.env` into the web app, so cloud keys must **not** go there, or
`./dev.sh`, e2e and verify would read and write the real data.

- Cloud keys for the Mac live in a separate file, `closet-agent/.env.cloud` (git-ignored, blocked for agents like
  `.env`). Only the pipeline (`db.py`, `import_wardrobe.py`, `migrate_to_supabase.py`) loads it. The web app never
  does; in the container the keys come from Container App secrets.
- `closet-agent/.env` keeps only `ANTHROPIC_API_KEY`, as today.
- The "must be signed in" guard is switched on by an explicit flag, `CLOSET_CLOUD=1`, set in the Dockerfile, not by
  `NODE_ENV` (e2e and verify run `next start`, which is production too). With `CLOSET_CLOUD=1` the app refuses to
  start unless `DATABASE_URL`, `SUPABASE_URL` and the keys are all set. Without it: local folder + PGlite, auth off.

### 10. Category list from the database, not the folder tree

`lib/wardrobe.ts` `taxonomy()` reads the folders of `database/wardrobe/`, which don't exist in the container. It
feeds `/api/items`, Stats, the Wardrobe grouping, `recommend.ts`, and `ootd.ts` (`wardrobeTypes`, which goes into
the outfit prompt).

- `taxonomy()` becomes a query: distinct `folder_category`, `folder_subcategory` from `items`, sorted the same way
  as today. Those columns are exactly the folder names, and no folder is empty today, so the list is identical and
  the prompt text doesn't change. A unit test checks the query gives the same result as the folder scan on the
  same data. Because the prompt input is unchanged, no eval run is needed.
- Trade-off: an empty folder no longer shows up. That's fine: a category with no clothes has nothing to show.

### 11. Local data for dev, e2e and verify

- A one-time script (`web/scripts/sqlite-to-pglite.mts`, or part of the move script) converts the frozen
  `database/closet.db` into a PGlite folder `database/pglite/`. Run it once after the move; re-running rebuilds it.
- Verify copies `database/pglite/` (instead of `closet.db`) and keeps linking `wardrobe/` read-only, as today.
- `tests/helpers/tempData.ts` and the e2e seed create fresh PGlite databases from `schema.sql` (instead of
  `node:sqlite`), as they create fresh SQLite files today.
- The local snapshot is **not** refreshed from the cloud. New clothes still land in `database/wardrobe/` (the
  pipeline's input), so the snapshot will gain photos with no local rows; local views just don't show them. A
  "pull cloud data down" script is a possible follow-up, out of scope here.

## Files that change under `web/src/lib/`

| File                                                                                      | Change                                                       |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `db/connection.ts`                                                                        | `postgres` or PGlite behind `query()`; replaces `withDb`     |
| `db/items.ts`, `db/outfits.ts`, `db/stats.ts`                                             | async, Postgres placeholders; all SQL stays here             |
| `storage.ts`                                                                              | storage interface + local / Supabase backends; drafts by key |
| `photos.ts`                                                                               | read originals through storage instead of `fs`               |
| `wardrobe.ts` (`taxonomy()`)                                                              | category list from the database (decision 10)                |
| `paths.ts`                                                                                | data folder only for the local backend                       |
| new `supabase.ts` (or `auth.ts`)                                                          | Supabase clients (server auth check, storage)                |
| callers of `db/` (`ootd.ts`, `recommend.ts`, `stats.ts`, `calendar.ts`, `wardrobe.ts`, …) | `await`                                                      |

Also: `src/proxy.ts` (new), `src/app/login/` (new), the two file-serving API routes, the menu (sign out),
`next.config.ts` (`output: "standalone"`), `Dockerfile`, `.github/workflows/deploy.yml`, `tests/helpers/tempData.ts`
and the e2e seed (PGlite instead of `node:sqlite`).

**LLM calls:** none added, none removed. Prompts don't change, so no eval is needed.

## New dependencies (to approve)

| Where    | Package                                  | Why                               |
| -------- | ---------------------------------------- | --------------------------------- |
| web      | `postgres`                               | Supabase Postgres driver          |
| web      | `@electric-sql/pglite`                   | Postgres for local dev and tests  |
| web      | `@supabase/supabase-js`, `@supabase/ssr` | Auth (session cookie) and Storage |
| pipeline | `psycopg[binary]`                        | Postgres from Python              |

## Cost, expected per month

| Piece                 | Expected               | What would make it cost                          |
| --------------------- | ---------------------- | ------------------------------------------------ |
| Azure Container Apps  | $0 (inside free grant) | min replicas ≥ 1, or more than ~100 active hours |
| GitHub Actions + GHCR | $0 (public repo)       | making the repo private                          |
| Supabase (free plan)  | $0                     | over 500 MB DB / 1 GB storage / 5 GB download    |
| Azure logs            | $0                     | logs left on without a cap                       |
| Claude API            | same as today          | usage                                            |

Known limit: a free Supabase project **pauses after 7 days without use** (it emails a warning first, and can be
resumed from the dashboard). Accepted for now; Supabase Pro ($25/month) removes it.

## Risks

- **Cold start** may be slower than 30 s (image: Node + sharp + onnxruntime + the cut-out model). Measured in
  verification; if it's bad, the next step is loading the model lazily or a smaller image, not min replicas ≥ 1.
- **PGlite vs. real Postgres** differences: unit tests run on PGlite; one manual check runs the app against the real
  Supabase before the move is called done.
- **Async rewrite of `lib/db/`** touches many callers; existing unit and e2e tests are the safety net.

## Left to the builder

Marked _(Builder's call)_ above: column types, log setting, `sync_labels.py` follow-up, Python test approach. Also:
exact file split of the storage backends, the login page's look (match the existing style), and the order of tasks
(suggested: Postgres layer → storage layer → auth → container → deploy workflow → move script → pipeline → verify).
