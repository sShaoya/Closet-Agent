# Proposal

## Why

Closet Agent only runs on the user's Mac, so it can't be used from the phone when out, which is when outfits are worn
and photographed. Stage 3 puts it in the cloud, behind a sign-in, for close to $0 per month in hosting.

## What Changes

- The app runs in a Docker container on Azure Container Apps (scales to zero when idle), reachable over HTTPS from
  any network. Deploys run from GitHub Actions.
- Records move from the SQLite file to Supabase Postgres; photos, collages, outfit drafts and recommendation
  collages move to Supabase Storage. The cloud becomes the only copy. A one-time script moves today's data, keeping
  ids; `closet.db` and the original photos are only read.
- Wardrobe photos are stored in the cloud as smaller WebP copies (at most 1200 px); originals stay on the Mac.
- Sign-in with Supabase Auth: one user, email and password, no sign-up. Every page and API needs a session; a menu
  item signs out.
- The category list comes from the imported items in the database instead of the folder tree on disk.
- `import_wardrobe.py` (still run on the Mac) writes new items to Supabase and uploads their photos.
- Local dev, unit tests, e2e tests and the verify skill run on a local Postgres (PGlite) and local files, with
  sign-in off, and never use the cloud data.
- New dependencies: `postgres`, `@electric-sql/pglite`, `@supabase/supabase-js`, `@supabase/ssr` (web);
  `psycopg[binary]` (pipeline).

**Out of scope:** adding clothes from the phone; more than one user or sign-up; a phone layout redesign or
installable app (PWA); moving hand labels and eval data; the old Python UI scripts (`agent.py`, `wardrobe_page.py`,
`chat_page.py`); refreshing the local snapshot from the cloud; keeping a replica always on (cold starts accepted);
Supabase Pro (the free project's 7-day inactivity pause is accepted).

## Capabilities

### New Capabilities

- `app-access`: who may use the app: sign-in, sign-out, and blocking every page and API without a session; sign-in
  off for local runs.
- `cloud-hosting`: where the app and its data live: reachable from the phone, data kept in the cloud across idle
  stops and deploys, the one-time move, and local runs kept away from cloud data.

### Modified Capabilities

- `wardrobe-catalog`: the import also uploads each new photo to the cloud (no item without its photo), and the
  app's category list comes from imported items rather than reading the folders.

## Impact

- `closet-agent/web/src/lib/db/*` (async, Postgres), `lib/storage.ts`, `lib/photos.ts`, `lib/paths.ts`,
  `lib/wardrobe.ts` and every caller of `lib/db/`; new `src/proxy.ts`, `/login` page, sign-out in the menu; the
  file-serving API routes; `next.config.ts`; new `Dockerfile` and `.github/workflows/deploy.yml`.
- Tests: `tests/helpers/tempData.ts`, the e2e seed and the verify skill switch from SQLite to PGlite.
- `closet-agent/pipeline/db.py`, `import_wardrobe.py`, new `schema.sql` and `migrate_to_supabase.py`.
- Config: new git-ignored `closet-agent/.env.cloud` (agent access blocked like `.env`); secrets live in the
  Container App. New one-time setup guide `closet-agent/DEPLOY.md`.
- No change to prompts or the number of Claude calls.
