# Design: import photo updates

## 1 Context & Scope

Issue 21, spec 3. When the user replaces a wardrobe photo on the Mac and keeps its name, the import skips it ("path
already in the database"), so the cloud keeps the old photo. Five items are in this state today (coat 138, skirt
102, boots 105, jacket 149, sweater 226). Even after a new upload, two saved copies (a **cache**: a copy kept to
load faster) would keep showing the old photo: the server's resized copy and the phone's copy.

| Today                                                     | After                                                                          |
| --------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Import skips any path already in the database             | Import compares a **checksum** (a fingerprint of the file's bytes, SHA-256)    |
| A replaced photo never reaches the cloud                  | Same path, new checksum → upload again, re-tag, keep the item id               |
| Moving a photo to another folder creates a duplicate item | New path with a known checksum → warning, skipped                              |
| Server copy `138-480.webp`, phone copy kept 1 day         | Checksum in both names: `138-<checksum>-480.webp`, `/api/photos/138?w=480&v=…` |
| A photo deleted on the Mac: nothing said                  | Warning only; the item stays in the cloud                                      |

**Goals**

- A replaced photo shows in the app (Wardrobe, Stats, chat) right after the import, and Claude matches against it.
- The item keeps its id, so its outfit history and eval labels stay valid.
- The 5 photos already replaced get fixed by the first run.

**Out of scope**

- Flattening the wardrobe folder, keys by file name only, the vocabulary file, dropping `folder_*` (issue 21 specs
  1, 2, 4). Here the key stays the full path.
- Storing original photos in the cloud (410 MB; the free plan has 1 GB, and every server wake-up would download them).
- Outfit photos: they are never replaced.

**Constraints and LLM calls**

- First run: 0 Claude calls (all 224 photos uploaded again, no re-tagging).
- Per import run afterwards: 1 Haiku call per new photo and per changed photo; 0 for unchanged ones.
- Browsing the app: no change in calls.

## 2 High-Level Architecture

```mermaid
flowchart LR
  MAC["Mac wardrobe folder<br/>original photos"] --> IMP["import_wardrobe.py<br/>checksum each photo"]
  IMP -->|"upload (replaces)"| ST["Cloud Storage<br/>shrunk photo, same key"]
  IMP -->|"checksum, tags"| DB["items.checksum"]
  DB --> API["/api/photos/:id?v=…<br/>photos.ts cache"]
  ST --> API
  API --> PHONE["phone cache<br/>1 year"]
  API --> CL["Claude matching<br/>(resized copy)"]
```

- `import_wardrobe.py`: computes each Mac photo's checksum and decides: skip, upload, upload + re-tag, or warn.
- Cloud Storage: one shrunk copy per item; an upload with the same key replaces it.
- `items.checksum`: the checksum of the Mac original at its last upload; the one place that knows the version.
- `/api/photos` and `photos.ts`: put the checksum in the server copy's file name; the photo address carries it too.
- Phone cache: may keep a photo for a year, because a new photo always has a new address.

## 3 Key Workflows

One import run, for one photo on the Mac:

```mermaid
sequenceDiagram
  participant I as import_wardrobe.py
  participant DB as items table
  participant S as Cloud Storage
  participant C as Claude (Haiku)
  I->>I: checksum of the Mac photo
  I->>DB: item with this path?
  alt found, checksum empty (first run)
    I->>S: upload
    I->>DB: save checksum (tags unchanged)
  else found, same checksum
    I-->>I: skip
  else found, other checksum
    I->>S: upload (replaces the old photo)
    I->>C: tag the new photo
    I->>DB: save checksum + tags, same id
  else not found, checksum belongs to another item
    I-->>I: warn "looks like item N (same photo)", skip
  else not found, new checksum
    I->>S: upload
    I->>C: tag
    I->>DB: insert item with checksum
  end
  Note over I,DB: upload fails → nothing saved, the next run tries again<br/>tagging fails → checksum not saved, the next run tries again
```

After all photos: one warning per item whose photo is no longer on the Mac.

Viewing a photo afterwards: the page builds `/api/photos/138?w=480&v=7b02…`. The phone has no copy under that address,
so it asks the server. The server has no `138-7b02…-480.webp`, so it resizes the new photo from Storage. The old
copies are never asked for again.

## 4 Component Design & Interfaces

**`closet-agent/pipeline/import_wardrobe.py` (`import_all`): changed**

- Does: for each Mac photo, the five cases in section 3; then warns about items missing on the Mac.
- Called by: the user (`python import_wardrobe.py`).
- In → out: wardrobe folder → uploads, Haiku calls (new and changed photos only), rows inserted or updated; printed
  lines per photo and a summary with counts (uploaded, re-tagged, skipped, warned).
- Change: today it skips any known path.

**`closet-agent/pipeline/db.py`: changed**

- Does: new helpers to find an item by path or by checksum, save a checksum, and save checksum + tags together.
- Change: `insert_item` also stores the checksum.

**`closet-agent/pipeline/schema.sql`: changed**

- Change: `items.checksum` (text, empty for items not uploaded since this change).

**`closet-agent/web/src/lib/wardrobe.ts` (`photoUrl`) and `src/lib/photos.ts` (`resizedPhoto`): changed**

- Does: the photo address and the server copy's name include the checksum when the item has one.
- In → out: item `{id: 138, checksum: "7b02…"}` → `/api/photos/138?w=480&v=7b02…` and `138-7b02…-480.webp`.
- Change: items without a checksum keep today's address and name (the local dev copy, tests).

**`closet-agent/web/src/app/api/photos/[id]/route.ts`: changed**

- Change: the phone may keep the photo for a year when the address carries the checksum; 1 day otherwise.

## 5 Design Decisions & Trade-offs

### Core

**1. How the saved copies notice a new photo**

- Problem: the server and the phone keep the old photo under the same name and address.
- Options:
  - Checksum in the names (the user's idea): a new photo gets a new address and a new server file name.
  - Keep copies briefly: every page load asks the cloud again, to catch a change that is rare.
  - The import deletes old copies: it runs on the Mac and can't reach the phone.
- Choice: checksum in the names.
- Why: nobody has to be told to delete anything; an address always means one exact photo, so the phone can keep it
  for a year. Principle: content-addressed names.
- Cost: old server copies stay until the server restarts (it wipes them when it sleeps).

**2. First run: filling in 224 empty checksums**

- Problem: an empty checksum can't tell "changed" from "never had one", and the cloud has only shrunk copies, so the
  original's checksum can't be computed from it.
- Options:
  - Save checksums only: free, but the 5 replaced photos are missed for good.
  - Upload everything once, no re-tagging (rule: empty checksum → upload, save checksum).
  - Treat all as changed: 224 Haiku calls, and every item's tags may change.
- Choice: upload everything once, no re-tagging.
- Why: fixes the 5 photos for free and touches no tags; the 5 are the same clothes, so their tags still fit.
- Cost: 224 uploads on the first run (a few minutes).

### Good to know

- The checksum is of the Mac original, saved in the database: comparing never downloads anything.
- A changed photo is re-tagged (1 Haiku call) and keeps its id (issue 21).
- A new path whose checksum belongs to another item: warn and skip, so no duplicate is created; the user fixes it by
  hand (issue 21: duplicates are rare). All 225 photos have different checksums today.
- A photo deleted on the Mac: warning only; the Mac folder is an inbox, the cloud owns the catalog (issue 21).
- Old server copies: nothing to clean; the server's disk is wiped when it sleeps.
- Chat review cards (changed after review, the user's call): they are saved on the phone, so their photo address has
  no version and is kept 1 day, as before. A replaced photo shows there within a day; re-checking every time was
  rejected as wasted downloads for a rare case.

### Builder's call

- Column name `checksum`, SHA-256 hex; the address carries the first 16 characters (`v=`).
- `ADD COLUMN IF NOT EXISTS` in `schema.sql`, run once on the cloud before the deploy (`DEPLOY.md`).

## 6 Failure Handling & Risks

| What can fail                                         | Effect                            | How it's handled                                  |
| ----------------------------------------------------- | --------------------------------- | ------------------------------------------------- |
| Upload fails                                          | Cloud keeps the old photo         | Nothing saved; the next run tries again           |
| Upload works, tagging fails                           | New photo, old tags, old checksum | The next run sees "changed" again and retries     |
| The web app is deployed before the column exists      | Items can't be read               | Run `schema.sql` on the cloud first (`DEPLOY.md`) |
| A page opened before the import shows the old address | Old photo until the page reloads  | Accepted                                          |
| A chat review card saved on the phone keeps its address | Old photo in that card | No version in its address: kept 1 day, as before (user's call after review) |
| Two different items with the identical photo file     | The second is skipped as a rename | Warning names both; none today                    |

## 7 Code Impact

- Changed: `pipeline/import_wardrobe.py`, `pipeline/db.py`, `pipeline/schema.sql`, `web/src/lib/types.ts`,
  `web/src/lib/db/items.ts`, `web/src/lib/wardrobe.ts`, `web/src/lib/photos.ts`,
  `web/src/app/api/photos/[id]/route.ts`, `DEPLOY.md`, and their tests.
- SQL: `db.py` (Python) and `lib/db/items.ts` (web). No prompt changes; tagging uses the existing `tag_image`.
- No new dependencies (`hashlib` and Node's `crypto` are built in).
