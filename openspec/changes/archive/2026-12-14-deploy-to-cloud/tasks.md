# Tasks

## Test plan

Paths: web tests in `closet-agent/web/tests/`, e2e in `closet-agent/web/e2e/`, Python in `closet-agent/pipeline/tests/`.
Existing suites (`db.test.ts`, `wardrobe.test.ts`, `photos.test.ts`, `storage.test.ts`, all e2e specs) keep their
assertions; they move from SQLite to PGlite and become async, which is the regression net for decision 1.

| #   | Test case                                                                                         | Requirement                       | Scenario                                     | Technique                    | Level     | Existing / new                                   | Why it's needed                                                      |
| --- | ------------------------------------------------------------------------------------------------- | --------------------------------- | -------------------------------------------- | ---------------------------- | --------- | ------------------------------------------------ | -------------------------------------------------------------------- |
| 1   | `query()` on PGlite: insert returns id; `COUNT` comes back as a number                            | Data survives stops and deploys   | Deploy keeps data                            | equivalence                  | unit      | new                                              | Postgres returns `bigint` as text; Stats would show "3" + 1 = "31"   |
| 2   | `transaction()` rolls back an outfit whose item ids don't exist                                   | Data survives stops and deploys   | Deploy keeps data                            | failure                      | unit      | existing `db.test.ts` "rolls back…" (made async) | half-saved outfits                                                   |
| 3   | items / outfits / wear stats / days logged give today's results on PGlite                         | Usable from the phone             | Phone on mobile data                         | regression                   | unit      | existing `db.test.ts` (made async)               | SQL rewrite (`?`→`$1`, `INSERT OR IGNORE`) changes results           |
| 4   | category list from items: same order as the folder scan; flat category has no subcategories       | Items come from the photo folders | New subcategory folder                       | equivalence                  | unit      | existing `wardrobe.test.ts` taxonomy (rewritten) | prompt text and Wardrobe tabs must not change                        |
| 5   | a folder with no imported items is not in the list                                                | Items come from the photo folders | Folder with no imported items                | boundary (0 items)           | unit      | new                                              | new behaviour from the spec delta                                    |
| 6   | local storage backend: put/get/delete/list by key; key with `..` rejected                         | Data survives stops and deploys   | Draft across an idle stop                    | equivalence + failure        | unit      | existing `db.test.ts` storage (adapted)          | keys come from the browser: path escape                              |
| 7   | draft expiry read from `createdAt` in its JSON: 1 ms under 24 h loads, 1 ms over is missing       | Data survives stops and deploys   | Draft across an idle stop                    | boundary                     | unit      | existing `db.test.ts` draft expiry (adapted)     | file mtimes don't exist in cloud storage                             |
| 8   | Supabase backend sends the right method, URL, key and body (fetch faked)                          | Data survives stops and deploys   | Draft across an idle stop                    | equivalence + failure        | unit      | new                                              | wrong bucket/path/header = silent data loss in the cloud only        |
| 9   | resized photo cache works from a storage key; local backend still rebuilds when original changes  | Usable from the phone             | Phone on mobile data                         | regression                   | unit      | existing `photos.test.ts` (adapted)              | photos must load without a disk folder                               |
| 10  | cloud config check: `CLOSET_CLOUD=1` + a missing setting throws naming it; unset → no auth        | No sign-in on local runs          | Cloud settings missing; Local dev            | equivalence + failure        | unit      | new                                              | cloud must never run unprotected                                     |
| 11  | API route without session → 401, handler body not run (no DB read, no Claude call)                | Nothing works without signing in  | API without a session                        | failure                      | unit      | new                                              | anyone with the URL could spend Claude money                         |
| 12  | proxy: page without session → redirect `/login`; `/login` and static files pass                   | Nothing works without signing in  | Page without a session                       | equivalence                  | unit      | new                                              | a missed matcher leaves a page open                                  |
| 13  | sign-in action: wrong pair → "Wrong email or password."; right pair → redirect `/` (auth faked)   | Sign in with email and password   | Correct sign-in; Wrong password              | equivalence                  | unit      | new                                              | exact message from the spec                                          |
| 14  | locally the menu has no Sign out and `/wardrobe` opens with no sign-in page                       | No sign-in on local runs          | Local dev                                    | regression                   | e2e       | existing `navigation.spec.ts` (+1 assertion)     | local e2e/verify would break if auth leaked into local runs          |
| 15  | Python `db.py` on Postgres: insert/list/exists, unique image path                                 | Import tags each new photo once   | Re-run the import                            | regression                   | unit (py) | existing `test_db.py` (moved to Postgres)        | the pipeline writes to the cloud database now                        |
| 16  | import: upload fails → no item stored, next photo continues                                       | Import tags each new photo once   | Photo upload fails                           | failure                      | unit (py) | new                                              | an item without a photo shows a broken image forever                 |
| 17  | shrink: wardrobe photo → WebP ≤ 1200 px, transparency kept                                        | Close to no hosting cost          | A month of normal use                        | boundary (1199/1200/4000 px) | unit (py) | new                                              | free storage/download limits                                         |
| 18  | move: copies rows with same ids, resets id sequence, uploads files, prints matching counts        | One-time move keeps every record  | Move into an empty cloud                     | equivalence                  | unit (py) | new                                              | ids are referenced by outfit links and photo URLs                    |
| 19  | move refuses when cloud has items; writes nothing                                                 | One-time move keeps every record  | Cloud already has data                       | failure                      | unit (py) | new                                              | a second run would duplicate or clash                                |
| 20  | e2e and dev never read cloud settings: web app ignores `.env.cloud`                               | Local runs never use cloud data   | Cloud keys present on the Mac                | failure                      | unit      | new                                              | tests writing to real data (anti-goal)                               |
| 21  | whole app in the cloud from a phone on mobile data: sign in, log outfit, see Calendar             | Usable from the phone; Sign in    | Phone on mobile data                         | end-to-end                   | manual    | new                                              | only a real deployment proves HTTPS, secrets, storage, auth together |
| 22  | cold start after ≥ 15 min idle: time to first page, target < 30 s                                 | Idle app wakes on first visit     | First visit after a night                    | measurement                  | manual    | new                                              | the main UX cost of scale-to-zero                                    |
| 23  | redeploy, then same counts on Wardrobe/Stats/Calendar; draft made before an idle stop still saves | Data survives stops and deploys   | Deploy keeps data; Draft across an idle stop | state transition             | manual    | new                                              | containers lose their disk                                           |
| 24  | Azure + Supabase usage pages after a week of use: $0 hosting, within free limits                  | Close to no hosting cost          | A month of normal use                        | measurement                  | manual    | new                                              | catches a wrong replica or log setting early                         |
| 25  | signed-in: app works as before on the Mac (verify skill run, chat + outfit + pages)               | Usable from the phone             | Phone on mobile data                         | regression                   | verify    | verify skill                                     | the PGlite + storage rewrite could break any page                    |

**Left out:** separate tests per Postgres driver (`postgres` vs PGlite go through the same `query()`; the real one is
covered by case 21); e2e with sign-in on (needs a real Supabase project; cases 11–13 cover the logic, 21 the real
thing); "No sign-up" scenario beyond checking the login page has no sign-up link (sign-ups are off in Supabase,
a dashboard setting, checked in task 8.1); Supabase's 7-day pause (accepted, not ours to test).

**SPEC GAPs:** none found. The sign-in page's look is not in the spec (matches the existing style).

**Scenarios with no automatic test:** Phone on mobile data, First visit after a night, A month of normal use: they
need the real cloud (manual cases 21, 22, 24).

## 1. Foundations: dependencies, schema, secrets file

- [x] 1.1 Install the approved dependencies and add the shared Postgres schema; verify `npm run typecheck` and `npm test` still pass
  - Files: `closet-agent/web/package.json`, `closet-agent/pipeline/requirements.txt`, new `closet-agent/pipeline/schema.sql`
  - Install (approved in design): web `postgres`, `@electric-sql/pglite`, `@supabase/supabase-js`, `@supabase/ssr`;
    dev `@electric-sql/pglite-socket` (**not yet approved: ask the user first**, used only by Python tests, task 6.1);
    Python `psycopg[binary]`.
  - `schema.sql`: same tables, columns and indexes as `SCHEMA` in `pipeline/db.py`, Postgres syntax. Ids
    `INTEGER GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY` (int4, so drivers return numbers; "by default" lets the
    move keep ids). `created_at TEXT NOT NULL DEFAULT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`
    (same format as SQLite's). Then `ALTER TABLE … ENABLE ROW LEVEL SECURITY` for all three tables, no policies.
    `CREATE … IF NOT EXISTS` everywhere so it can be re-run.
- [x] 1.2 Add `.env.cloud` handling; verify `git check-ignore closet-agent/.env.cloud` prints the path and an agent Read of it is blocked
  - Files: `closet-agent/.gitignore` (add `.env.cloud`), `.claude/settings.json` (deny Read/Edit of
    `closet-agent/.env.cloud`, same as `.env`), new `closet-agent/.env.cloud.example` (names only:
    `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).

## 2. Postgres in the web app

- [x] 2.1 New query layer `lib/db/connection.ts` with PGlite locally and `postgres` in the cloud
  - Files: `web/src/lib/db/connection.ts` (rewrite), `web/tests/connection.test.ts` (new), `web/src/lib/paths.ts`
    (add `PGLITE_DIR = path.join(DATA_DIR, "pglite")`)
  - Interfaces — produces:
    `query<T>(sql: string, params?: unknown[]): Promise<T[]>`;
    `transaction<T>(fn: (tx: { query: typeof query }) => Promise<T>): Promise<T>`;
    `closeDb(): Promise<void>` (tests). Driver: `process.env.DATABASE_URL` set → `postgres(url, { prepare: false })`;
    else one PGlite per `PGLITE_DIR`, created on first use, runs `pipeline/schema.sql` once on open.
  - Failing tests first: `"returns inserted ids as numbers"` (insert item → `typeof id === "number"`);
    `"returns COUNT as a number"` (`SELECT COUNT(*)::int AS n` on 2 rows → `{ n: 2 }`); `"rolls back a failed
transaction"` (insert then throw → 0 rows).
- [x] 2.2 Move the test helpers and `db.test.ts` to PGlite; make `lib/db/items.ts`, `outfits.ts`, `stats.ts` async; verify all of `db.test.ts` passes
  - Files: `web/tests/helpers/tempData.ts` (`makeDataDir`, `insertItem` now async, write through `query()`; schema
    from `schema.sql` instead of parsing `db.py`), `web/tests/db.test.ts`, `web/src/lib/db/{items,outfits,stats}.ts`
  - Interfaces — produces (same names, now async): `listItems(): Promise<Item[]>`, `getItem(id)`,
    `insertOutfit(o): Promise<number>`, `getOutfit(id)`, `listOutfitsBetween(from, to)`, `wearStats(since)`,
    `daysLogged(since)`, plus new `listFolders(): Promise<{ category: string; subcategory: string }[]>`
    (`SELECT DISTINCT folder_category, folder_subcategory FROM items`).
  - SQL: `?` → `$n`; `INSERT OR IGNORE` → `ON CONFLICT DO NOTHING`; `RETURNING id`; `COUNT(...)::int`;
    `insertOutfit` inside `transaction()`.
  - Failing test first: the existing `db.test.ts` cases with `await`; they fail until the functions are async.
- [x] 2.3 Await the async database functions in every caller; verify `npm run lint && npm run typecheck && npm test`
  - Files: `src/lib/{closetSummary,collage,ootd,recommend}.ts`, `src/lib/llm/{outfit,recommend}.ts`,
    `src/app/api/{items,photos/[id],outfits/[id]/photo,outfits/[id]/collage}/route.ts`,
    `src/components/{calendar/OutfitCalendar,stats/Stats,stats/StatRow,wardrobe/Wardrobe,wardrobe/SubcategoryTiles,wardrobe/ItemCard}.tsx`
    (server components may be `async`), and their tests.
  - No new test: typecheck finds every missed `await` (a `Promise` used as an array fails to compile); existing
    unit tests cover behaviour.
- [x] 2.4 Seed e2e and verify from PGlite; verify `npm run test:e2e` passes and `verify.sh launch && doctor` works
  - Files: `web/e2e/seed.mts` (write through PGlite into `$CLOSET_DATA_DIR/pglite`), new
    `web/scripts/sqlite-to-pglite.mts` (reads `database/closet.db` read-only with `node:sqlite`, writes
    `database/pglite/` keeping ids, then resets the identity sequences; refuses if the target exists unless
    `--replace`), new `web/scripts/db-query.mts` (prints a query's rows; replaces the `sqlite3` CLI in verify),
    `.claude/skills/verify-closet-agent/scripts/verify.sh` (copy `database/pglite/` instead of `closet.db`; use
    `db-query.mts` for counts), `.claude/skills/verify-closet-agent/SKILL.md` (same wording change).
  - Run `node web/scripts/sqlite-to-pglite.mts` once (reads the real `closet.db`, writes only the new
    `database/pglite/`; back up nothing since nothing existing is changed). Check: printed item count 183, outfits 6.

## 3. Category list from the database

- [x] 3.1 `taxonomy()` from imported items; verify `wardrobe.test.ts` passes with the same expected lists as today
  - Files: `web/src/lib/wardrobe.ts`, `web/tests/wardrobe.test.ts`, callers from 2.3 (`api/items/route.ts`,
    `Stats.tsx`, `Wardrobe.tsx`, `ootd.ts`, `recommend.ts`)
  - Interfaces — produces: pure `taxonomyFrom(folders: { category: string; subcategory: string }[]): Taxonomy`
    (a row with `subcategory === category` means a flat category: no subcategory entry; order by `CATEGORY_ORDER`,
    unknown categories last, subcategories sorted — same rules as today's folder scan); `taxonomy(): Promise<Taxonomy>`
    = `taxonomyFrom(await listFolders())`. `isFlatCategory(group, tax)` and `groupItems(items, tax)` take `tax`
    explicitly (no default that reads disk).
  - Failing tests first: rewrite `"reads folders in CATEGORY_ORDER…"` to feed `taxonomyFrom` the rows matching the
    old fixture folders and expect the **same** result as today; new `"leaves out a folder with no imported
items"` (rows only for `shoes` → no `upper_body`); `"is flat when the only subcategory equals the category"`.
  - The prompt input is unchanged (same list), so no eval run.

## 4. Files through one storage module

- [x] 4.1 Storage interface with a local-folder backend; drafts dated by `createdAt`; verify storage, draft and recommendation tests pass
  - Files: new `web/src/lib/storage/{index,local}.ts` (replaces `src/lib/storage.ts`; keep the exported names
    callers use), `web/tests/storage.test.ts`, `web/tests/db.test.ts` (draft parts)
  - Interfaces — produces: `type FileStore = { get(key): Promise<Buffer | undefined>; put(key, bytes: Buffer,
contentType: string): Promise<void>; remove(key): Promise<void>; list(prefix): Promise<string[]>;
version(key): Promise<number | undefined> }`; `fileStore(): FileStore` (local unless `SUPABASE_URL` and
    `CLOSET_CLOUD=1`); existing helpers become async: `writeOutfitFiles`, `saveDraft`, `loadDraft(id, now)`,
    `deleteOldDrafts(now)`, `deleteDraft`, `saveRecommendationCollage`, plus `readRecommendation(name):
Promise<Buffer | undefined>`. Local `version` = file mtime; keys containing `..` or starting with `/` throw.
  - Draft JSON gets `createdAt` (ms); expiry uses it. Failing tests first: existing "loads a draft 1 ms under 24
    hours old" / "1 ms over" rewritten to set `createdAt`, not mtime; new `"rejects a key that leaves the data
folder"` (`"../closet.db"` throws).
- [x] 4.2 Supabase Storage backend; verify `storage-supabase.test.ts` passes with `fetch` faked
  - Files: new `web/src/lib/storage/supabase.ts`, new `web/tests/storage-supabase.test.ts`
  - Uses `@supabase/supabase-js` `storage.from("closet")` with the service-role key (server only). `version()`
    returns `0` for an existing object (objects are never rewritten under the same key; the resize cache is
    empty after each restart). `get` of a missing object → `undefined`; any other error throws.
  - Failing tests first (inject a fake `fetch` into the client): `put` → POST `…/storage/v1/object/closet/outfits/a.jpg`
    with `Authorization: Bearer <service key>` and `content-type: image/jpeg`; `get` 404 → `undefined`; `get` 500 →
    throws.
- [x] 4.3 Photos and file routes read through storage; verify `photos.test.ts` and `recommendationsRoute.test.ts` pass
  - Files: `web/src/lib/photos.ts`, `web/src/app/api/outfits/[id]/collage/route.ts`,
    `web/src/app/api/recommendations/[file]/route.ts`, `web/src/lib/paths.ts` (`dataFile` only used by the local
    backend), `web/tests/photos.test.ts`
  - Interfaces: `resizedImage(key: string, cacheKey: string, width: number, cacheDir?)` reads bytes via
    `fileStore().get(key)` and rebuilds when `version(key)` is newer than the cached file.
  - Failing test first: existing `"…rebuilds when the original changes"` rewritten to pass a key (local backend).

## 5. Sign-in

- [x] 5.1 Cloud config check; verify `cloudConfig.test.ts` passes
  - Files: new `web/src/lib/cloudConfig.ts`, new `web/tests/cloudConfig.test.ts`, `web/src/instrumentation.ts`
    (call the check at server start)
  - Interfaces — produces: `isCloud(): boolean` (`CLOSET_CLOUD === "1"`); `assertCloudConfig(env = process.env): void`
    throws `Missing cloud settings: X, Y` for any of `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
    `SUPABASE_SERVICE_ROLE_KEY` missing when cloud; does nothing when not cloud.
  - Failing tests: cloud + only `DATABASE_URL` → throws message naming the other three; not cloud + nothing → no
    throw; `"web app never loads .env.cloud"` (read `next.config.ts`, assert it loads only `../.env`).
- [x] 5.2 Session check for API routes and pages (`proxy.ts`); verify `auth.test.ts` passes
  - Files: new `web/src/lib/auth.ts`, new `web/src/proxy.ts`, every `web/src/app/api/**/route.ts`, new
    `web/tests/auth.test.ts`. Read `node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md` and
    `02-guides/authentication.md` first.
  - Interfaces — produces: `currentUser(): Promise<{ id: string } | null>` (always `{ id: "local" }` when not cloud;
    else `@supabase/ssr` server client `auth.getUser()`); `withAuth(handler)` wraps a route handler: no user →
    `Response.json({ error: "Not signed in" }, { status: 401 })` without calling `handler`. Proxy: not cloud → pass;
    cloud and no session → `/api/*` 401, other paths redirect to `/login`; matcher skips `/login`, `/_next/*`,
    `/favicon.ico`.
  - Failing tests (Supabase client faked): `withAuth` with no user → 401 and the handler spy not called; with a user →
    handler result; proxy → `/wardrobe` redirects to `/login`, `/api/chat` 401, `/login` passes.
- [x] 5.3 Login page and Sign out in the menu; verify unit tests pass and e2e `navigation.spec.ts` asserts no Sign out locally
  - Files: new `web/src/app/login/page.tsx`, new `web/src/app/login/actions.ts` (server action), new
    `web/src/components/LoginForm.tsx`, `web/src/components/NavBar.tsx`, new `web/tests/loginAction.test.ts`,
    `web/e2e/navigation.spec.ts`
  - Copy (from the spec): button "Sign in"; error "Wrong email or password."; menu item "Sign out". No sign-up link.
    Sign out only rendered when `isCloud()`.
  - Failing tests: action with auth faked to fail → returns `{ error: "Wrong email or password." }`; success →
    redirect to `/`; e2e: on the local app the menu has no "Sign out" and `/wardrobe` opens directly.

## 6. Pipeline on Postgres and the one-time move

- [x] 6.1 `pipeline/db.py` on Postgres; verify `npm run test:py` passes
  - Files: `closet-agent/pipeline/db.py`, `closet-agent/pipeline/vocab.py` (load `../.env.cloud`),
    `closet-agent/pipeline/tests/conftest.py`, `closet-agent/pipeline/tests/test_db.py`
  - `connect()` uses `psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row)` and runs `schema.sql`;
    no `DATABASE_URL` → exits with "DATABASE_URL missing: add it to closet-agent/.env.cloud". `?` → `%s`.
    `SCHEMA` constant removed (web reads `schema.sql` since 2.2).
  - Tests: a session fixture starts `npx pglite-server` (from `@electric-sql/pglite-socket`, task 1.1) on a free port
    with a temp data dir and passes its URL; existing `test_insert_and_list_items` and
    `test_image_path_is_unique` (now `psycopg.errors.UniqueViolation`) pass unchanged otherwise.
- [x] 6.2 Cloud upload + shrink helpers; verify `test_cloud_storage.py` passes
  - Files: new `closet-agent/pipeline/cloud_storage.py`, new `closet-agent/pipeline/tests/test_cloud_storage.py`
  - Interfaces — produces: `shrink_wardrobe_photo(path: Path) -> bytes` (Pillow, WebP quality 85, longest side ≤ 1200,
    alpha kept, never enlarged); `upload(key: str, data: bytes, content_type: str, client: httpx.Client | None = None)`
    (POST `{SUPABASE_URL}/storage/v1/object/closet/{key}`, `Authorization: Bearer {SUPABASE_SERVICE_ROLE_KEY}`,
    raises on non-2xx).
  - Failing tests: 4000×2000 RGBA PNG → WebP 1200×600 with alpha; 800×600 → stays 800×600; `upload` with an
    `httpx.MockTransport` → right URL and headers; 500 → raises.
- [x] 6.3 Import uploads before inserting; verify `test_import_wardrobe.py` passes
  - Files: `closet-agent/pipeline/import_wardrobe.py`, new `closet-agent/pipeline/tests/test_import_wardrobe.py`
  - In `import_all`, after `tag_image`: `upload(path, shrink_wardrobe_photo(img), "image/webp")`, then
    `db.insert_item`. Upload error → print `❌ {path}: upload failed: …`, no insert, continue.
  - Failing test (tagger and upload faked, two photos, first upload raises): only the second item is in the DB;
    tagger called twice; output contains "upload failed".
- [x] 6.4 One-time move script; verify `test_migrate_to_supabase.py` passes
  - Files: new `closet-agent/pipeline/migrate_to_supabase.py`, new `closet-agent/pipeline/tests/test_migrate_to_supabase.py`
  - Interfaces: `migrate(sqlite_path: Path, data_dir: Path, pg_conn, upload=upload) -> dict[str, int]` returns
    counts `items, outfits, outfit_items, files`. Steps per design decision 7: refuse if cloud `items` or `outfits`
    has rows (`SystemExit("Cloud already has data: nothing changed")`); copy rows with their ids in one
    transaction; `setval` each identity sequence to `MAX(id)`; upload wardrobe photos shrunk (key = `image_path`),
    outfit photos and collages as-is (`image/jpeg`); print counts read vs written. Opens SQLite with
    `?mode=ro` URI.
  - Failing tests: SQLite with 2 items, 1 outfit (ids 5, 9, 3) → Postgres has the same ids; next inserted item gets
    id 10; fake upload got 4 keys; returned counts `{items: 2, outfits: 1, outfit_items: 2, files: 4}`; second run →
    `SystemExit`, no new rows, no uploads.

## 7. Container and deploy

- [x] 7.1 Standalone build and Dockerfile; verify the GitHub Actions build job succeeds (no Docker on the Mac)
  - Files: `web/next.config.ts` (`output: "standalone"`), new `web/Dockerfile`, new `web/.dockerignore`
    (excludes `.env*`, `.cache`, `.models`, `node_modules`, `tests`, `e2e`)
  - Dockerfile: Node 24 slim; `ENV TZ=America/Vancouver CLOSET_CLOUD=1 NODE_ENV=production`; download
    `u2netp.onnx` (was `u2net_human_seg.onnx`, too big for 1 GB) from the rembg GitHub release with a pinned URL and `sha256sum -c` into `.models/`;
    copy `.next/standalone`, `.next/static`, `public`, and `pipeline/schema.sql`; `CMD node server.js` on port 3000.
- [x] 7.2 Deploy workflow; verify a manual run pushes `ghcr.io/sshaoya/closet-agent:<sha>` and updates the Container App
  - Files: new `.github/workflows/deploy.yml`
  - `workflow_dispatch` only (push-to-main trigger left off). Jobs: checkout → build and push image to GHCR (public
    package) → `azure/login` with OIDC (`AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` repo
    secrets) → `az containerapp update --image …`. Runs `npm run lint && npm run typecheck && npm test` first.
- [x] 7.3 Setup guide; verify every command in it was run during 8.1 and matches what worked
  - Files: new `closet-agent/DEPLOY.md`
  - Sections in order: create Supabase project (region near Vancouver; turn off sign-ups; create the one user;
    private bucket `closet`; run `schema.sql`); fill `.env.cloud`; Azure: resource group, Container Apps
    environment with logs **off** (decision: no Log Analytics, so no log bill), Container App (0.5 vCPU / 1 GiB,
    min 0, max 1, ingress external on 3000, secrets as env); GitHub OIDC federated credential and repo secrets;
    first deploy; run the move; daily use (`import_wardrobe.py`, deploy); costs to watch.

## 8. Go live and verify

- [x] 8.1 With the user: create the cloud resources per `DEPLOY.md`, run the move, deploy; verify move counts read = written (183 items, 6 outfits)
  - The user creates accounts and pastes secrets; the agent never reads `.env.cloud`. Running the move makes no
    Claude calls.
- [x] 8.2 In-app verification on the Mac (verify-closet-agent skill): chat, outfit photo, recommendation, Wardrobe, Stats, Calendar on the PGlite copy; evidence in `.verify/<run>/`
- [x] 8.3 Cloud check (manual cases 21–23): on the phone over mobile data, sign in, wrong password message, log an outfit, see it on the Calendar, sign out; measure cold start after ≥ 15 min idle; redeploy and compare counts; record results in this task
  - 2026-12-14: the user ran the phone checks (sign in, wrong password, outfit logged and on the Calendar, sign
    out). Cold start 24.3 s (target < 30 s), then 0.28 s warm. After several redeploys the cloud reads 180 items,
    5 outfits, 19 outfit pieces; newest outfits #7 and #8 were logged from the phone. Down from 183/6 because the
    user removed 3 duplicate items and 3 outfits on 2026-12-14 (backup: `database/cloud-backup-20261214.json`).
  - Found while checking: the image needed onnxruntime in the build and 1 Gi of memory (collage), and the app now
    stays awake 10 min after the last request (deploy.yml sets the cooldown).
- [x] 8.4 All checks: `npm run lint && npm run typecheck && npm test`, `npm run test:e2e`, `npm run test:py` pass; one week later check Azure cost and Supabase usage pages (case 24)
  - 2026-12-14: lint and typecheck clean, unit 205/205, e2e 29/29, Python 28/28. The week-later cost check
    (case 24) can't happen before merging: moved to the follow-up below.

## Workflow follow-up

- Run the `reviewer` agent on the change, fix critical and important findings (failing test first), then archive.
- Before merging `stage-3` into `main`: remove the TEMPORARY `push: branches: [stage-3]` trigger from
  `.github/workflows/deploy.yml`, and afterwards the `stage-3` federated credential in Azure (DEPLOY.md step 4.2).
- Around 2026-12-22 (case 24): check the Azure cost page (awake hours vs the ~100 h free grant) and Supabase usage.
- Next stage (case 23, second half): on the phone, send an outfit photo, leave the review card > 10 min so the app
  sleeps, then Save: the outfit should appear on the Calendar (the draft lives in Supabase Storage, not the container).
- 2026-12-14 reviewer on `main...HEAD`: no critical; fixed the important one (pipeline prepared statements on the
  pooler) and the minor ones (deploy concurrency, 404 for bad ids, route list found on disk, Python save read back
  on a new connection, dates here). Each code fix had a failing test first.
- Before merging `stage-3` into `main`: reviewer on `main...HEAD`; merge only when the user says so.
