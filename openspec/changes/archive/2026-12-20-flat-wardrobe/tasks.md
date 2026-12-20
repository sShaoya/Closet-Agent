# Tasks: flat wardrobe

## 1. Names in the database and the cloud

- [x] 1.1 `items.name`, `image_path` no longer required; `db` helpers by name (case 1)
  - Files: `closet-agent/pipeline/schema.sql`, `closet-agent/pipeline/db.py`, `closet-agent/pipeline/tests/test_db.py`
  - Interfaces (produce): `insert_item(conn, name, tags, checksum=None) -> int`; `item_by_name(conn, name)`;
    `item_by_checksum(conn, checksum)` returns `id`, `name`; `list_items` returns `name`
  - Failing tests first: insert by name and read back through a new connection; schema runs twice; `image_path` may be
    empty
  - Code: `ADD COLUMN IF NOT EXISTS name TEXT UNIQUE`; `ALTER COLUMN image_path DROP NOT NULL` (guarded so it can run
    again)
- [x] 1.2 `cloud_storage.wardrobe_key(name)` and `remove(key)` (case 2)
  - Files: `closet-agent/pipeline/cloud_storage.py`, `closet-agent/pipeline/tests/test_cloud_storage.py`

## 2. Migration script

- [x] 2.1 `flatten_wardrobe.py add` (cases 3, 4, 7)
  - Files: `closet-agent/pipeline/flatten_wardrobe.py` (new), `closet-agent/pipeline/tests/test_flatten_wardrobe.py`
  - Interfaces: `add(conn, upload, data_dir, dry_run=True) -> report`; stops if two photos share a name
  - Code: for each row, name = file name of `image_path`; upload the shrunk Mac photo to `wardrobe/<name>`, then set
    `name`; finally check every row has a name and an uploaded key
- [x] 2.2 `flatten_wardrobe.py mac` (cases 3, 5, 7)
  - Interfaces: `mac(data_dir, label_files, dry_run=True) -> report`
  - Code: move photos into `wardrobe/`, remove the empty subfolders, re-key `manual_labels.json` and
    `eval_runs/claude-haiku-5-5.json` by name; check counts and values
- [x] 2.3 `flatten_wardrobe.py remove` (cases 6, 7)
  - Interfaces: `remove(conn, delete, dry_run=True) -> report`; refuses while any row has no `name`
  - Code: delete the old keys (`image_path` values), then drop `image_path`, `folder_category`, `folder_subcategory`

## 3. Pipeline by name

- [x] 3.1 Import by name in the flat folder (cases 8, 9, 10, 11)
  - Files: `closet-agent/pipeline/import_wardrobe.py`, its tests, `closet-agent/pipeline/vocab.py` (`folder_of`
    removed)
  - Code: walk `wardrobe/*`; subfolders → warning; report vs. `manual_labels.json`; missing-photo warning by name
- [x] 3.2 Label page, review page, eval, browsing page by name; delete `sync_labels.py` (cases 14, 15)
  - Files: `label_app.py`, `review_app.py`, `evaluate.py`, `wardrobe_page.py`, `tagger.py` (if keyed by path), their
    tests; delete `sync_labels.py` and `migrate_to_supabase.py` with its test (one-off from 2026-12-14 that writes
    `folder_*`)

## 4. Web app by name

- [x] 4.1 `Item.name`; photos, matching, collages use `wardrobe/` + name (cases 12, 13)
  - Files: `web/src/lib/types.ts`, `web/src/lib/db/items.ts`, `web/src/lib/photos.ts`, `web/src/lib/collage.ts`,
    tests and helpers, `web/e2e/seed.mts`
  - Code: one function `wardrobeKey(item)`; `npm run test:e2e`

## 5. Real move, with the user

- [x] 5.1 Backups; `add` (dry run, real); `mac` (dry run, real); eval numbers equal (case 14). Local data copy
      skipped (user OK, 2026-12-20): it is already stale; rebuild it when the in-app check is needed
- [x] 5.2 Final `schema.sql` (fresh databases: `name`, no old columns), `DEPLOY.md`, `AGENTS.md`; merge, deploy, the
      user checks the phone; `remove` (dry run, real, with the user's OK)
      Don't import new photos between the deploy and `remove`: their rows have no `image_path`, so going back to
      the old app would break their photos (reviewer).
