# Design: flat wardrobe

## 1 Context & Scope

Issue 21, specs 2 and 4. A photo's category label is kept in three places: the hand labels (`manual_labels.json`),
the folder path (`wardrobe/upper_body/coat/x.png`) and the database (`folder_category`, `folder_subcategory`, and the
path in `image_path`). The user's rule: **a photo's label lives only in the JSON; nothing about folders exists**, on
the Mac, in the database or in the web app. A folder that looks like a label would be read as one.

| Today                                                                     | After                                                                   |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Photos in `wardrobe/<category>/<subcategory>/`                            | All photos in one flat `wardrobe/` folder                               |
| A new photo is labelled by the folder it is dropped in                    | It is labelled in the label page (category, subcategory, colours, …)    |
| Row: `image_path` (with folders), `folder_category`, `folder_subcategory` | Row: `name` (the file name only); the folder columns are gone           |
| Cloud photo key = the path with folders                                   | Cloud photo key = `wardrobe/` + name                                    |
| Labels and saved eval answers keyed by path                               | Keyed by file name                                                      |
| Import report: Claude vs. the folder                                      | Import report: Claude vs. the JSON labels; "N photos have no label yet" |
| Browse by category in Finder                                              | Browse in `wardrobe_page.py`, grouped by the JSON labels                |

**Goals**

- One place for each fact: the label in the JSON, Claude's tags in the database, the photo identified by its name.
- The app on the phone never breaks during the move; nothing is lost.

**Out of scope**

- Eval label files with a dev/test split (spec 5). Outfit eval labels already store only file names: unaffected.

**Constraints and LLM calls**

- The move makes 0 Claude calls. The import keeps 1 Haiku call per new or replaced photo.
- All 224 file names are unique today, so a name identifies a photo.

## 2 High-Level Architecture

```mermaid
flowchart LR
  MAC["Mac: database/wardrobe/<name>"] --> IMP["import_wardrobe.py"]
  LBL["manual_labels.json<br/>name → your labels"] --> LP["label_app.py / wardrobe_page.py"]
  MAC --> LP
  IMP -->|"upload wardrobe/<name>"| ST["Cloud Storage"]
  IMP -->|"name, checksum, Claude's tags"| DB["items.name"]
  LBL -.->|"report only"| IMP
  DB --> APP["web app: photo = wardrobe/ + name"]
  ST --> APP
```

- Mac folder: flat; holds photos only.
- `manual_labels.json`: the user's labels, keyed by file name (`category`, `subcategory`, colours, pattern, …).
- `import_wardrobe.py`: knows photos by name; compares Claude's tags with the JSON only for its report.
- `items.name`: the photo's identity in the cloud; the cloud key and the Mac path are both computed from it.
- `wardrobe_page.py`: the browsing view, grouped by the JSON labels ("no label yet" for the others).

## 3 Key Workflows

The move, in the order that never breaks the running app ("add, switch, then remove"):

```mermaid
sequenceDiagram
  participant M as Migration script
  participant ST as Cloud Storage
  participant DB as Cloud items
  participant A as App on the phone
  Note over M: backups first: Mac folder, JSON files, all item rows
  M->>ST: 1. copy each photo to the new key wardrobe/NAME (old key stays)
  M->>DB: 1. add the name column and fill it (image_path stays, no longer required)
  Note over A: old app still reads image_path + old keys: works
  M->>M: 1. flatten the Mac folder, re-key labels and saved eval answers by name
  Note over A: 2. deploy the new app (reads name), the user checks the phone
  M->>DB: 3. drop image_path, folder_* (with the user's OK)
  M->>ST: 3. delete the old keys (with the user's OK)
```

Every step can be run as a dry run first (prints what it would change). If anything looks wrong before step 3, the old
data is still there: go back by deploying the old app.

A new photo afterwards: drop it in `wardrobe/` → import (upload, Claude tags it, in the app at once) → label it in the
label page whenever convenient; the import's report counts photos without a label.

## 4 Component Design & Interfaces

**`closet-agent/pipeline/flatten_wardrobe.py`: new (run once, step by step)**

- Does: `add` (copy cloud photos to `wardrobe/<name>`, add and fill `name`), `mac` (move Mac photos into the flat
  folder, re-key `manual_labels.json` and `eval_runs/*.json` by name), `remove` (drop the old columns, delete the old
  cloud photos). Dry run by default; each step checks its result by reading it back.
- Called by: the developer, with the user's OK for each real run.
- In → out: cloud rows + Storage + Mac folder → the same data under names; 0 Claude calls.

**`closet-agent/pipeline/import_wardrobe.py`: changed**

- Change: walks the flat folder; knows items by `name`; the replaced / moved / missing rules from
  `import-photo-updates` stay (moved = same checksum, new name). Photos in a subfolder are not imported (warning).
  The report compares Claude's tags with the JSON labels and counts unlabelled photos.

**`closet-agent/pipeline/label_app.py`, `wardrobe_page.py`, `evaluate.py`, `review_app.py`: changed;
`sync_labels.py`: deleted**

- Change: photos by name from the flat folder; category and subcategory chosen in the label page, saved in the JSON.

**`closet-agent/pipeline/schema.sql`, `db.py`: changed**

- Change: `items.name` (unique) replaces `image_path`; `folder_category`, `folder_subcategory` removed.

**`closet-agent/web/src/lib/types.ts` (`Item`), `lib/db/items.ts`, `lib/photos.ts`, collage and storage code: changed**

- Change: `Item.name` replaces `imagePath`; one function gives the cloud key (`wardrobe/` + name).

## 5 Design Decisions & Trade-offs

### Core

**1. What the row stores about the photo**

- Problem: `image_path` holds folders, and `folder_*` copy the label.
- Options:
  - A new column `name` with the file name; the key `wardrobe/` + name is computed.
  - Keep `image_path`, holding `wardrobe/<name>`.
- Choice: `name` (the user).
- Why: the column says exactly what it holds; "path" would hint at folders again.
- Cost: renaming in about ten code places.

**2. How a new photo gets its category label**

- Problem: without folders, a new photo arrives with no label.
- Options:
  - Import first, label later in the label page; the report counts unlabelled photos.
  - Label first; the import refuses unlabelled photos.
- Choice: import first, label later (the user).
- Why: a new item is in the app at once; the label page never shows Claude's guess, so labelling later is unbiased.
- Cost: some items may stay unlabelled for a while (20 today).

**3. The order of the move**

- Problem: the app on the phone reads `image_path` and the old keys until the new app is deployed.
- Options:
  - Move everything, then deploy: the app shows no photos until the deploy.
  - Add, switch, then remove: copy photos and add `name` first, deploy, then delete the old things.
- Choice: add, switch, then remove (the user, in their words: "d adds name only, e as usual, then delete image_path,
  then the old photos").
- Why: the running app always finds what it reads; going back is easy until the last step.
- Cost: every photo is in the cloud twice for a while (about 25 MB).

### Good to know

- `sync_labels.py` is deleted: moving a photo means nothing any more.
- Deleting old columns and old cloud photos happens only after the phone check, with the user's OK, after backups.
- `wardrobe_page.py` is the browsing view: grouped by the JSON labels, "no label yet" for the rest.
- The local data copy (frozen 2026-12-14, used by the in-app check) is not migrated (changed during the build, with
  the user's OK: it was already stale). `web/scripts/sqlite-to-pglite.mts` now writes `name`, so it can be rebuilt.

### Builder's call

- Script name `flatten_wardrobe.py`; cloud prefix `wardrobe/`; `image_path` loses `NOT NULL` in step 1 so the new import
  can insert rows before step 3.

## 6 Failure Handling & Risks

| What can fail                                      | Effect                                     | How it's handled                                                                              |
| -------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| A copy to the new key fails halfway                | Some names have no cloud photo yet         | Step 1 checks every key exists before it reports success; re-run copies only the missing ones |
| Two photos with the same name                      | One would overwrite the other              | The script stops before changing anything; none today                                         |
| The new app is deployed before step 1              | New app finds no `name`: no photos         | Deploy notes: step 1 first; the script's check must pass                                      |
| An import runs between steps 1 and 3 with old code | Rows without `name`                        | Step 3 refuses while any row has no `name`                                                    |
| Step 3 deletes something still needed              | Lost photos or data                        | Only after the phone check and the user's OK; backups first                                   |
| Labels re-keyed wrongly                            | Eval scores drop or photos look unlabelled | Same number of labels before and after; eval numbers identical                                |

## 7 Code Impact

- New: `pipeline/flatten_wardrobe.py` and its tests.
- Changed: `pipeline/schema.sql`, `db.py`, `import_wardrobe.py`, `label_app.py`, `wardrobe_page.py`,
  `review_app.py`, `evaluate.py`, `cloud_storage.py`; web `lib/types.ts`, `lib/db/items.ts`, `lib/photos.ts`, the
  collage and storage code, tests, e2e seed; `DEPLOY.md`, `AGENTS.md` (folder rules).
- Deleted: `pipeline/sync_labels.py`.
- SQL in `db.py`, `flatten_wardrobe.py` and `lib/db/`. No prompt changes, no new dependencies.
