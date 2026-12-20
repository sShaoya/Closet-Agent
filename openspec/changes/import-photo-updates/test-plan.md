# Test plan: import photo updates

## For you (approve this part)

| What must not go wrong                                               | What would happen                                  | How it's checked                                                                          | Cases      |
| -------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------- |
| A replaced photo creates a new item instead of updating the old one  | Outfit history split, eval labels point at nothing | Import test: same id after the update, outfit link still there, read via a new connection | 2, 6       |
| The first run calls Claude for all 224 items or changes their tags   | Cost, and tags you checked change                  | Import test: empty checksum → upload only, 0 tagging calls, tags identical                | 5          |
| A failure marks an item as updated while the cloud has the old photo | The new photo never gets uploaded or tagged        | Import tests: upload fails / tagging fails → old checksum kept, next run tries again      | 3, 4       |
| The app keeps showing the old photo                                  | The change does nothing you can see                | Web tests: photo address and server copy name change with the checksum                    | 12, 13, 15 |
| The import re-uploads or re-tags unchanged photos every run          | Slow imports, needless Claude calls                | Import test: second run → no upload, no Claude call                                       | 1          |
| A moved photo becomes a duplicate                                    | Two coats in the wardrobe                          | Import test: warning names the item, nothing added                                        | 6          |
| The app is deployed before the cloud has the new column              | Wardrobe pages fail                                | DEPLOY.md step; manual check                                                              | manual     |

**Not tested, and why**

- Real uploads in tests: they use the existing fake upload, like today's import tests. The real first run is the
  first real upload (manual check).
- The phone's own cache: tests check the address and the `Cache-Control` header the server sends; what a phone does
  with them is standard browser behaviour.

**Manual checks**

- [ ] Run `schema.sql` on the cloud; `items.checksum` exists.
- [ ] First real import: 224 uploaded, 0 Claude calls, every item has a checksum; a second run does nothing.
- [ ] After deploying: the 5 replaced photos (coat 138, skirt 102, boots 105, jacket 149, sweater 226) show the new
      photo in the live app on the phone.

## For the builder

| #   | Test case                                                                                                           | Requirement                       | Scenario                         | Technique        | Level                | Existing / new                                                           | Why it's needed                               |
| --- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------- | -------------------------------- | ---------------- | -------------------- | ------------------------------------------------------------------------ | --------------------------------------------- |
| 1   | Import twice with no changes: second run makes 0 uploads, 0 tag calls, rows identical                               | Import tags each new photo once   | Re-run the import                | State transition | integration (PGlite) | new                                                                      | Unchanged photos re-uploaded every run        |
| 2   | Photo at an item's path replaced: 1 upload, 1 tag call, same id, new tags and checksum, outfit link kept (new conn) | A replaced photo updates its item | Photo replaced under same name   | State transition | integration (PGlite) | new                                                                      | Duplicate item or lost outfit history         |
| 3   | Replaced photo, tagging raises: old tags and old checksum kept, error printed; next run tags it again               | A replaced photo updates its item | Tagging the replaced photo fails | Failure          | integration (PGlite) | new                                                                      | Item marked done while tags are stale         |
| 4   | Replaced photo, upload fails: no tag call, row unchanged                                                            | A replaced photo updates its item | (failure)                        | Failure          | integration (PGlite) | new                                                                      | Tags of a photo the cloud doesn't have        |
| 5   | Item with empty checksum: 1 upload, 0 tag calls, checksum saved, tags identical (new conn)                          | Items without a checksum…once     | First run after this change      | Equivalence      | integration (PGlite) | new                                                                      | 224 Claude calls or changed tags on first run |
| 6   | New path whose checksum belongs to item N: no upload, no tag call, no row added, warning names N                    | Import warns about…renames        | Photo moved to another folder    | Equivalence      | integration (PGlite) | new                                                                      | Duplicate items                               |
| 7   | Item whose photo is missing on the Mac: row unchanged, warning names the item, run continues                        | Import warns about…missing photos | Photo deleted on the Mac         | Failure          | integration (PGlite) | new                                                                      | Silent drift between Mac and cloud            |
| 8   | New photo: inserted with its checksum (new conn)                                                                    | Import tags each new photo once   | (new photo)                      | Equivalence      | integration (PGlite) | existing tests extended                                                  | New items left without a checksum             |
| 9   | Upload failure for a new photo stores nothing; tried again next time                                                | Import tags each new photo once   | Photo upload fails               | Failure          | integration (PGlite) | existing (`test_upload_failure_…`, `test_a_photo_whose_upload_failed_…`) | Regression                                    |
| 10  | `db` helpers: insert with checksum, find by path / by checksum, save checksum, save checksum + tags (new conn)      | A replaced photo updates its item | —                                | Equivalence      | unit (PGlite)        | new                                                                      | Wrong row updated                             |
| 11  | `schema.sql` run twice: `items.checksum` exists, no error                                                           | Items without a checksum…once     | —                                | Boundary         | unit (PGlite)        | new                                                                      | Second deploy fails on the migration          |
| 12  | `photoUrl`: item with checksum → `/api/photos/138?w=480&v=<first 16>`; without → `/api/photos/138?w=480`; the summary used by chat cards never has `v` | Item photos show their latest…    | Replaced coat photo              | Equivalence      | unit                 | existing test extended                                                   | Old address kept, phone shows old photo       |
| 13  | `resizedPhoto`: cache file `138-<16>-480.webp`; a new checksum → rebuilt from the store although an old file exists | Item photos show their latest…    | Replaced coat photo              | State transition | unit (temp dir)      | new                                                                      | Server (and Claude) keep the old photo        |
| 14  | Items read from the database carry `checksum` (null when empty)                                                     | Item photos show their latest…    | —                                | Equivalence      | integration (PGlite) | new                                                                      | Checksum never reaches the address            |
| 15  | Photo route: `v` equal to the item's checksum → `max-age` one year; no `v` or another `v` → one day                 | Item photos show their latest…    | Unchanged photo                  | Equivalence      | integration (route)  | new                                                                      | A year-long cache of a photo that can change  |

**Left out**

- E2E for the new photo: cases 12–15 cover the address, the cache name and the header; the e2e seed has no checksums,
  so existing `wardrobe.spec.ts` keeps checking the no-checksum path (unchanged behaviour).
- Re-tag (`--retag`): unchanged; it doesn't touch photos or checksums.

**SPEC GAPs**

- None. (Case 15's "another `v`" branch is a builder detail: an old page asking with an old checksum gets the current
  photo but only for a day.)
