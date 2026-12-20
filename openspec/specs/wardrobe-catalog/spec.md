# wardrobe-catalog Specification

## Purpose

Define where wardrobe items come from and what is known about each one: photos sorted into folders, tagged by
Claude offline, with tagging accuracy measured against the user's hand labels. Baseline of Stage 1.

## Requirements

### Requirement: Items come from the photo folders

Wardrobe items SHALL come from photos placed in `wardrobe/<category>/<subcategory>/` (or `wardrobe/<category>/`
for a category without subcategories). The folder tree SHALL define the categories and subcategories. The folder
a photo is in SHALL be kept as its true category, separately from Claude's prediction. The app SHALL take its list
of categories and subcategories from the imported items' folders, so a folder with no imported items is not shown.

#### Scenario: New subcategory folder

- **WHEN** a new subfolder with photos is added under a category and imported
- **THEN** it appears as a subcategory with those items

#### Scenario: Folder with no imported items

- **WHEN** a new subfolder is created but nothing in it has been imported yet
- **THEN** the app's category list doesn't include it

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

### Requirement: Tags use a fixed vocabulary

Each item's tags SHALL contain: an item type (a few words), 1 or 2 colour families from a fixed list (black, white,
grey, brown, blue, green, red, pink, purple, yellow, orange, metallic, multicolor), a pattern (solid or
patterned), a warmth level from 0 (no warmth role) to 5 (cold, below 3 °C) rated for the item worn on its own,
and a one-sentence description with distinguishing details.

#### Scenario: Tagged item

- **WHEN** a photo is imported
- **THEN** its tags use only values from the vocabulary above

### Requirement: Tagging accuracy is measurable

There SHALL be an evaluation that scores Claude's tags against the user's hand labels (category, subcategory,
main colour, pattern) and can be re-run without new Claude calls for photos already scored.

#### Scenario: Re-run the evaluation

- **WHEN** the evaluation is run again with no new labels
- **THEN** it prints the accuracy report without calling Claude

### Requirement: Subcategories follow the user's written rules

When Claude tags a wardrobe photo, it SHALL be given the user's subcategory rules along with the folder names. The
rules SHALL first choose the category, then apply only that category's steps in order: the first step that fits
decides the subcategory. Accessories and dresses have no rules. The rules text SHALL be the same one the outfit-photo
step uses.

#### Scenario: Fleece cardigan

- **WHEN** a striped fleece cardigan in `upper_body/fleece/` is tagged
- **THEN** its subcategory is `fleece`, not `sweater`

#### Scenario: Long raincoat

- **WHEN** a knee-length belted PU raincoat in `upper_body/raincoat/` is tagged
- **THEN** its subcategory is `raincoat`, not `coat`: the fabric step comes before length

#### Scenario: Sleeveless knit top

- **WHEN** a sleeveless ribbed knit top in `upper_body/tops/` is tagged
- **THEN** its subcategory is `tops`, not `sweater`

#### Scenario: Knit beanie

- **WHEN** a knit beanie in `accessories/hats/` is tagged
- **THEN** its category is `accessories` and its subcategory is `hats`, not `upper_body/sweater`

#### Scenario: Denim shorts

- **WHEN** denim shorts in `lower_body/shorts/` are tagged
- **THEN** their subcategory is `shorts`, not `jeans`

#### Scenario: Backless clogs

- **WHEN** backless leather clogs in `shoes/sandal/` are tagged
- **THEN** their subcategory is `sandal`

#### Scenario: High-top sneaker

- **WHEN** high-top canvas sneakers in `shoes/sneaker/` are tagged
- **THEN** their subcategory is `sneaker`, not `boots`

#### Scenario: Whole wardrobe

- **WHEN** all wardrobe photos are tagged with the rules, twice
- **THEN** every photo gets its folder's category and subcategory in both runs

#### Scenario: Rules file missing

- **WHEN** the tagger starts and the rules text cannot be read
- **THEN** it stops with an error that names the missing file, and tags nothing

### Requirement: Existing items can be tagged again in place

The import script SHALL offer a way to tag every item already in the database again with the current prompt. Each
item SHALL keep its id, photo and folder, so the outfits it belongs to are unchanged; only its tags (including the
predicted category and subcategory) are replaced. Items SHALL be updated one at a time, so a run that stops halfway can
be run again to finish.

#### Scenario: Re-tag after a prompt change

- **WHEN** the re-tag is run on a wardrobe of 204 items
- **THEN** 204 Claude calls are made, every item has new tags, and the number of items and outfit links is unchanged

#### Scenario: Item in a saved outfit

- **WHEN** an item that belongs to a saved outfit is tagged again
- **THEN** the outfit still lists that item

#### Scenario: Tagging one photo fails

- **WHEN** Claude fails for one item during the re-tag
- **THEN** that item keeps its old tags, the error is reported, and the run continues with the next item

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

## Open questions (not requirements)

- Is there a minimum tagging accuracy the project must keep, or is the evaluation only for monitoring?
  (2026-12-04: category 100%, subcategory 98.1%, main colour 88.8%, pattern 95.3%.)
- Are the Streamlit apps in `pipeline/` (`app.py`, `chat_page.py`, `wardrobe_page.py`, `agent.py`) still part of the
  product, or a retired prototype?
- The colour list is duplicated in the web app with only a partial drift check.
- Re-running the evaluation rewrites a committed file (`eval_runs/*_mismatches.csv`), which is out of date.
