# Proposal: flat wardrobe

## Why

A photo's category label is kept three times: in the hand labels, in its folder path, and in the database
(`folder_*`, `image_path`). Copies drift, and a folder that looks like a label will be read as one. The user's rule:
the label lives only in the hand-label file, and nothing about folders exists anywhere. Issue 21, specs 2 and 4.

## What Changes

- All wardrobe photos move into one flat `wardrobe/` folder on the Mac; a photo is identified by its file name.
- **BREAKING (data):** items get a `name` column; `image_path`, `folder_category`, `folder_subcategory` are removed.
  Cloud photos move to `wardrobe/<name>`.
- Hand labels and saved eval answers are keyed by file name. The label page sets category and subcategory; the import
  reports Claude vs. the hand labels and how many photos have no label yet.
- `wardrobe_page.py` becomes the browsing view, grouped by the hand labels. `sync_labels.py` is deleted.
- A one-off migration script moves everything in the order "add, switch, then remove", so the app on the phone never
  breaks; the final removals need the user's OK.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `wardrobe-catalog`: items come from one flat folder and are known by file name; labels live only in the hand-label
  file; the move keeps everything; replaced/renamed photo rules use names instead of paths.

## Impact

- Code: `pipeline/` (`schema.sql`, `db.py`, `import_wardrobe.py`, `label_app.py`, `review_app.py`, `evaluate.py`,
  `wardrobe_page.py`, `vocab.py`, `cloud_storage.py`, new `flatten_wardrobe.py`, `sync_labels.py` deleted); web
  `lib/types.ts`, `lib/db/items.ts`, `lib/photos.ts`, `lib/collage.ts`, tests, e2e seed; `DEPLOY.md`, `AGENTS.md`.
- Real data: Mac folder, cloud rows and photos, `manual_labels.json`, `eval_runs/`. Backups first; 0 Claude calls.

**Out of scope:** eval label files with a dev/test split (spec 5); outfit photos.

## Learning

Focus: **system architecture**. Questions to answer without looking when the change is done:

1. Why is a label hidden in a folder path dangerous? Where does each fact about a photo live after this change?
2. You moved about 224 cloud photos and rewrote every item's path. In what order, and how did you prove nothing was
   lost?
3. The photo's key changed from a path to a file name. What else pointed at the old path, and how did each one get
   updated?
