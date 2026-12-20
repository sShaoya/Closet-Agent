## REMOVED Requirements

### Requirement: Items come from the photo folders

**Reason**: Folders implied a second copy of each photo's label. Photos now sit in one flat folder, and labels live
only in the hand-label file.
**Migration**: Replaced by "Items come from one flat folder" and "Labels live only in the hand-label file".

## ADDED Requirements

### Requirement: Items come from one flat folder

Wardrobe items SHALL come from photos placed directly in the one `wardrobe/` folder on the Mac. A photo SHALL be
identified by its file name everywhere (database, cloud storage, labels, saved evaluation answers); no folder, path or
category SHALL be stored for it except Claude's tags. Photos inside a subfolder SHALL NOT be imported, and the import
SHALL warn, naming the subfolder and the number of photos.

#### Scenario: New photo

- **WHEN** `9A1AF35C….png` is put in `wardrobe/` and the import runs
- **THEN** it is uploaded and tagged once, and its item is known by the name `9A1AF35C….png`

#### Scenario: Photo in a subfolder

- **WHEN** a photo is put in `wardrobe/old/` and the import runs
- **THEN** no item is added for it, no Claude call is made, and a warning names `old` and the number of photos

#### Scenario: Subcategory with no items

- **WHEN** a subcategory is in the taxonomy file but no item has it yet
- **THEN** the Wardrobe shows no tile for it

### Requirement: Labels live only in the hand-label file

The user's labels for a photo (category, subcategory, colours, pattern) SHALL be stored only in the hand-label file,
keyed by file name, and set in the labelling page. A photo without a label SHALL still be imported. The import's
accuracy report SHALL compare Claude's tags with the hand labels and SHALL say how many photos have no label yet.

#### Scenario: Label a new photo

- **WHEN** the user opens a photo that has no label in the labelling page, picks Upper body › Coat and its colours, and
  saves
- **THEN** the hand-label file has an entry for that file name with that category and subcategory

#### Scenario: Import report

- **WHEN** the import runs and 20 of 224 photos have no label
- **THEN** the report compares Claude's tags with the 204 labels and says 20 photos have no label yet

### Requirement: The move to the flat folder keeps everything

Moving from folders to the flat folder SHALL keep every item's id, tags, checksum and outfits, every photo in the
cloud, every hand label and every saved evaluation answer. The app in use SHALL keep showing every photo at every step:
the new names are added before the app switches to them, and the old paths and old cloud photos are removed only
after the new app works, with the user's OK.

#### Scenario: Before the new app is deployed

- **WHEN** photos have been copied to their new cloud keys and items have their names, but the old app still runs
- **THEN** the old app still shows every photo

#### Scenario: After the move

- **WHEN** the move is complete
- **THEN** there are as many items, outfit links, hand labels and saved evaluation answers as before, and the
  evaluation prints the same accuracy

## MODIFIED Requirements

### Requirement: A replaced photo updates its item

Each item SHALL record a checksum of the Mac photo it was last uploaded from. When the photo with an item's name has a
different checksum, the import SHALL upload it again, tag it again with Claude and store the new tags and checksum,
keeping the item's id, so the outfits it belongs to are unchanged. If the upload or the tagging fails, the item's
stored checksum SHALL stay as it was, so the next import tries again.

#### Scenario: Photo replaced under the same name

- **WHEN** the user replaces `9A1AF35C….png` (item 138) with a new photo and runs the import
- **THEN** the new photo is uploaded, 1 Claude call re-tags item 138, it keeps id 138, and its outfits still list it

#### Scenario: Tagging the replaced photo fails

- **WHEN** the new photo is uploaded but Claude fails to tag it
- **THEN** the error is reported, item 138 keeps its old tags and checksum, and the next import tries it again

### Requirement: Import warns about likely renames and missing photos

A photo with a name not in the database whose checksum belongs to an existing item SHALL NOT be imported; the import
SHALL warn, naming the photo and that item. An item whose photo is no longer on the Mac SHALL stay in the database,
and the import SHALL warn, naming it. Warnings SHALL NOT stop the run.

#### Scenario: Photo moved to another folder

- **WHEN** the coat photo of item 138 is renamed from `9A1AF35C….png` to `coat.png` and the import runs
- **THEN** no item is added, and a warning says the photo looks like item 138

#### Scenario: Photo deleted on the Mac

- **WHEN** the photo of item 102 is deleted from the Mac and the import runs
- **THEN** item 102 is unchanged in the database, and a warning names item 102
