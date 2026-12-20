## MODIFIED Requirements

### Requirement: Import tags each new photo once

The import script SHALL tag every photo not yet in the database with Claude and store the tags; a photo whose stored
version matches the photo on the Mac SHALL be skipped. The web app SHALL NOT add, edit or delete items. Each new
item's photo SHALL be uploaded to cloud storage before the item is stored; if the upload fails, the item SHALL NOT be
stored, so the next import tries that photo again.

#### Scenario: Re-run the import

- **WHEN** the import is run again with no new or changed photos
- **THEN** no Claude calls are made, nothing is uploaded and no items change

#### Scenario: Photo upload fails

- **WHEN** a new photo is tagged but its upload to cloud storage fails
- **THEN** the script reports the error, stores no item for it, and continues with the next photo

## ADDED Requirements

### Requirement: A replaced photo updates its item

Each item SHALL record a checksum of the Mac photo it was last uploaded from. When the photo at an item's path has a
different checksum, the import SHALL upload it again, tag it again with Claude and store the new tags and checksum,
keeping the item's id, so the outfits it belongs to are unchanged. If the upload or the tagging fails, the item's
stored checksum SHALL stay as it was, so the next import tries again.

#### Scenario: Photo replaced under the same name

- **WHEN** the user replaces `wardrobe/upper_body/coat/9A1AF35C….png` (item 138) with a new photo and runs the import
- **THEN** the new photo is uploaded, 1 Claude call re-tags item 138, it keeps id 138, and its outfits still list it

#### Scenario: Tagging the replaced photo fails

- **WHEN** the new photo is uploaded but Claude fails to tag it
- **THEN** the error is reported, item 138 keeps its old tags and checksum, and the next import tries it again

### Requirement: Items without a checksum are uploaded again once

An item with no recorded checksum SHALL have its Mac photo uploaded again and its checksum recorded, without being
tagged again.

#### Scenario: First run after this change

- **WHEN** the import runs for the first time on a wardrobe of 224 items with no checksums
- **THEN** all 224 photos are uploaded, every item gets a checksum, no Claude calls are made, and no tags change

### Requirement: Import warns about likely renames and missing photos

A photo at a path not in the database whose checksum belongs to an existing item SHALL NOT be imported; the import
SHALL warn, naming the photo and that item. An item whose photo is no longer on the Mac SHALL stay in the database,
and the import SHALL warn, naming it. Warnings SHALL NOT stop the run.

#### Scenario: Photo moved to another folder

- **WHEN** the coat photo of item 138 is moved from the `coat` folder to `jacket` and the import runs
- **THEN** no item is added, and a warning says the photo looks like item 138

#### Scenario: Photo deleted on the Mac

- **WHEN** the photo of item 102 is deleted from the Mac and the import runs
- **THEN** item 102 is unchanged in the database, and a warning names item 102
