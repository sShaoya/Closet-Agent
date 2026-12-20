# Proposal: import photo updates

## Why

When the user replaces a wardrobe photo on the Mac and keeps its name, the import skips it, so the app and Claude keep
using the old photo. Five items are in this state today (coat 138, skirt 102, boots 105, jacket 149, sweater 226).
This is issue 21, spec 3, done first because it fixes a problem that already exists.

## What Changes

- Each item stores a **checksum** (SHA-256 of the Mac original at its last upload).
- The import compares checksums: unchanged → skip; same path, new photo → upload again and re-tag, keeping the item
  id; empty checksum → upload again and save the checksum (no re-tagging; this is what the first run does for all 224
  items and what fixes the 5 photos); new path with a known checksum → warning, skipped; photo gone from the Mac →
  warning only.
- The app's photo address and the server's resized copy carry the checksum, so a new photo shows at once; the phone
  may then keep a photo for a year instead of a day.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `wardrobe-catalog`: the import also updates replaced photos and warns about likely renames and missing photos.
- `wardrobe-browsing`: an item's photo shows its latest version right after the import.

## Impact

- Code: `pipeline/import_wardrobe.py`, `pipeline/db.py`, `pipeline/schema.sql` (new column `items.checksum`);
  `web/src/lib/types.ts`, `lib/db/items.ts`, `lib/wardrobe.ts`, `lib/photos.ts`, `app/api/photos/[id]/route.ts`;
  `DEPLOY.md`.
- Cloud data: one new column; the first import run uploads all 224 photos again (0 Claude calls). Run `schema.sql`
  on the cloud before deploying the web app.
- No new dependencies.

**Out of scope:** flattening the wardrobe folder and keys by file name, the vocabulary file, dropping `folder_*`, eval
label files (issue 21 specs 1, 2, 4, 5); original photos in the cloud; outfit photos.

## Learning

Focus: **system architecture**. Questions to answer without looking when the change is done:

1. You replace a photo but keep its file name. Which places can still hold the old photo, and how does the checksum
   make each one notice the change?
2. Why keep the item's id when its photo changes, instead of deleting the item and importing it again?
3. Why compare a SHA-256 checksum of the file instead of its "last changed" date?
