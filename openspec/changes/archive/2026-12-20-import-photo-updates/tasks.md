# Tasks: import photo updates

## 1. Checksum in the database

- [x] 1.1 Add `items.checksum` and the `db` helpers (cases 10, 11)
  - Files: `closet-agent/pipeline/schema.sql`, `closet-agent/pipeline/db.py`, `closet-agent/pipeline/tests/test_db.py`
  - Interfaces (produce): `checksum_of(path: Path) -> str` (SHA-256 hex of the file's bytes);
    `insert_item(conn, image_path, folder_category, folder_subcategory, tags, checksum: str | None = None) -> int`;
    `item_by_path(conn, image_path) -> dict | None` (`id`, `checksum`); `item_by_checksum(conn, checksum) -> dict | None`
    (`id`, `image_path`); `set_checksum(conn, item_id, checksum)`; `update_photo(conn, item_id, checksum, tags)` (checksum
    and tags in one commit)
  - Failing tests first: `test_schema_runs_twice_and_has_checksum` (connect twice, column `checksum` exists);
    `test_checksum_helpers_read_back` (insert with `"abc"` → `item_by_path` gives `abc`; `item_by_checksum("abc")`
    gives the id; `update_photo(id, "def", tags)` → a new connection reads `def` and the new tags)
  - Code: `ALTER TABLE items ADD COLUMN IF NOT EXISTS checksum TEXT;` with a comment; the helpers in `db.py`

## 2. Import uses the checksum

- [x] 2.1 Unchanged, empty-checksum and new photos (cases 1, 5, 8, 9)
  - Files: `closet-agent/pipeline/import_wardrobe.py`, `closet-agent/pipeline/tests/test_import_wardrobe.py`
  - Interfaces (consume): 1.1 helpers; `upload`, `shrink_wardrobe_photo`, `tag_image` as today
  - Failing tests first: `test_second_run_uploads_and_tags_nothing` (2 photos, run twice → second run: 0 uploads,
    0 tag calls); `test_empty_checksum_is_uploaded_once_without_tagging` (item inserted with `checksum=None` → 1
    upload, 0 tag calls, checksum = `checksum_of(photo)`, tags identical, read via a new connection); extend the
    new-photo path so the inserted row has its checksum
  - Code: `import_all` looks up `item_by_path`; same checksum → skip; `None` → upload, `set_checksum`; not found →
    today's path plus the checksum
- [x] 2.2 Replaced photo (cases 2, 3, 4)
  - Failing tests first: `test_replaced_photo_keeps_id_and_outfits` (item with an outfit link; photo bytes changed →
    1 upload, 1 tag call, same id, new checksum and tags, outfit link still there, new connection);
    `test_replaced_photo_tagging_fails_keeps_old_checksum` (tagger raises → old tags and checksum; second run calls
    the tagger again); `test_replaced_photo_upload_fails_changes_nothing` (upload raises → 0 tag calls, row unchanged)
  - Code: other checksum → upload, `tag_image`, `update_photo`; upload first, then tag, then save
- [x] 2.3 Warnings: likely rename and missing photo (cases 6, 7)
  - Failing tests first: `test_moved_photo_is_skipped_with_a_warning` (photo copied to a new path, original removed
    → no row added, 0 uploads, 0 tag calls, output names the item id); `test_missing_photo_warns_only` (row whose
    file is gone → row unchanged, output names the item id)
  - Code: not found by path but `item_by_checksum` finds one → print a warning, skip; after the loop, warn for every
    item whose `DATA_DIR / image_path` doesn't exist; summary line counts uploaded / re-tagged / skipped / warned

## 3. The app shows the latest photo

- [x] 3.1 Items carry the checksum; photo address and server copy use it (cases 12, 13, 14)
  - Files: `closet-agent/web/src/lib/types.ts`, `web/src/lib/db/items.ts`, `web/src/lib/wardrobe.ts`,
    `web/src/lib/photos.ts`, `web/tests/wardrobe.test.ts`, `web/tests/photos.test.ts`, the items DB test
  - Interfaces (produce): `Item.checksum: string | null`; `photoVersion(item: Item): string | null` (first 16
    characters, in `lib/wardrobe.ts`)
  - Failing tests first: `photoUrl` with checksum `"7b02…"` (64 chars) → `/api/photos/138?w=480&v=<first 16>`,
    without → unchanged; `resizedPhoto` with checksum → file `138-<16>-480.webp`; a second call with another
    checksum and a fake store returning new bytes rebuilds although the old file exists; `getItem` returns `checksum`
    (`null` for a row without one)
  - Code: select `checksum` in `items.ts`; `photoUrl` appends `&v=`; `resizedPhoto` cache key `${id}-${version}`
- [x] 3.2 Photo route: long cache only for the current version (case 15)
  - Files: `closet-agent/web/src/app/api/photos/[id]/route.ts`, the route test (`web/tests/idRoutes.test.ts` or a new
    `photoRoute.test.ts`)
  - Failing tests first: `v` equal to `photoVersion(item)` → `Cache-Control: private, max-age=31536000, immutable`;
    no `v` or another `v` → `private, max-age=86400`
  - Code: compare `v` with `photoVersion(item)`

## 4. Deploy notes and real run

- [x] 4.1 `DEPLOY.md`: run `schema.sql` on the cloud before deploying; "Add clothes" explains replaced, moved and
      deleted photos and the warnings
- [x] 4.2 Manual checks from `test-plan.md` with the user: column on the cloud, first real import (224 uploads, 0
      Claude calls), second run does nothing, the 5 replaced photos show in the live app after the deploy
