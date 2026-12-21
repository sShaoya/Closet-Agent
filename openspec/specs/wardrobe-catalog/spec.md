# wardrobe-catalog Specification

## Purpose

Define where wardrobe items come from and what is known about each one: photos in one flat folder, known by file name, tagged by
Claude offline, with tagging accuracy measured against the user's hand labels. Baseline of Stage 1.

## Requirements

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

Each item's tags SHALL contain: an item type (a few words), 1 or 2 colour families from the taxonomy file, a pattern
from the taxonomy file, a warmth level from 0 (no warmth role) to 5 (cold, below 3 °C) rated for the item worn on its
own, and a one-sentence description with distinguishing details.

#### Scenario: Tagged item

- **WHEN** a photo is imported
- **THEN** its tags use only values from the taxonomy file

### Requirement: Tagging accuracy is measurable

There SHALL be an evaluation that scores Claude's tags against the user's hand labels (category, subcategory,
main colour, pattern) and can be re-run without new Claude calls for photos already scored.

#### Scenario: Re-run the evaluation

- **WHEN** the evaluation is run again with no new labels
- **THEN** it prints the accuracy report without calling Claude

### Requirement: Subcategories follow the user's written rules

When Claude tags a wardrobe photo, it SHALL be given the user's subcategory rules along with the subcategory names from the taxonomy file. The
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

- **WHEN** high-top canvas sneakers (hand-labeled `shoes/sneaker`) are tagged
- **THEN** their subcategory is `sneaker`, not `boots`

#### Scenario: Whole wardrobe

- **WHEN** all wardrobe photos are tagged with the rules, twice
- **THEN** every labeled photo gets its hand-labeled category and subcategory in both runs

#### Scenario: Rules file missing

- **WHEN** the tagger starts and the rules text cannot be read
- **THEN** it stops with an error that names the missing file, and tags nothing

### Requirement: Existing items can be tagged again in place

The import script SHALL offer a way to tag every item already in the database again with the current prompt. Each
item SHALL keep its id, photo and name, so the outfits it belongs to are unchanged; only its tags (including the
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

### Requirement: Items without a checksum are uploaded again once

An item with no recorded checksum SHALL have its Mac photo uploaded again and its checksum recorded, without being
tagged again.

#### Scenario: First run after this change

- **WHEN** the import runs for the first time on a wardrobe of 224 items with no checksums
- **THEN** all 224 photos are uploaded, every item gets a checksum, no Claude calls are made, and no tags change

### Requirement: Import warns about likely renames and missing photos

A photo with a name not in the database whose checksum belongs to an existing item SHALL NOT be imported; the import
SHALL warn, naming the photo and that item. An item whose photo is no longer on the Mac SHALL stay in the database,
and the import SHALL warn, naming it. Warnings SHALL NOT stop the run.

#### Scenario: Photo renamed

- **WHEN** the coat photo of item 138 is renamed from `9A1AF35C….png` to `coat.png` and the import runs
- **THEN** no item is added, and a warning says the photo looks like item 138

#### Scenario: Photo deleted on the Mac

- **WHEN** the photo of item 102 is deleted from the Mac and the import runs
- **THEN** item 102 is unchanged in the database, and a warning names item 102

### Requirement: One taxonomy file

A single taxonomy file in git SHALL define the categories with their subcategories, the colour families with the
shades each covers, the patterns, and the rules Claude follows to choose a subcategory and colours. The tagger, the
import, the labelling and evaluation scripts and the web app SHALL all read it; none SHALL define these values or
rules elsewhere or read them from the folders or the database.

#### Scenario: Prompts unchanged by the move

- **WHEN** the taxonomy is read from the file instead of the folders and code constants
- **THEN** the text of the tagging prompt and of the outfit-photo prompt is exactly the same as before (at the time
  of the move; the outfit-photo prompt later gained the colour standard on purpose)

#### Scenario: A colour added once

- **WHEN** a colour family is added to the taxonomy file
- **THEN** the tagger, the labelling page and the outfit-photo step all accept it, with no other file changed

#### Scenario: Rules moved into the taxonomy file

- **WHEN** the subcategory rules and the colour rule are read from the taxonomy file instead of their old places
- **THEN** the text of the wardrobe tagging prompt is exactly the same as before, so no item needs tagging again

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

## Open questions (not requirements)

- Is there a minimum tagging accuracy the project must keep, or is the evaluation only for monitoring?
  (2026-12-04: category 100%, subcategory 98.1%, main colour 88.8%, pattern 95.3%.)
- Are the Streamlit apps in `pipeline/` (`app.py`, `chat_page.py`, `wardrobe_page.py`, `agent.py`) still part of the
  product, or a retired prototype?
- The colour list is duplicated in the web app with only a partial drift check.
- Re-running the evaluation rewrites a committed file (`eval_runs/*_mismatches.csv`), which is out of date.
