## MODIFIED Requirements

### Requirement: Items come from the photo folders

Wardrobe items SHALL come from photos placed in `wardrobe/<category>/<subcategory>/` (or `wardrobe/<category>/`
for a category without subcategories), for the subcategories the taxonomy file lists. The folder a photo is in SHALL
be kept as its true category, separately from Claude's prediction. Photos in a folder the taxonomy file doesn't list
SHALL NOT be imported, and the import SHALL warn, naming the folder and the number of photos skipped.

#### Scenario: New subcategory folder

- **WHEN** `vest` is added to the taxonomy file under `upper_body`, photos are put in `wardrobe/upper_body/vest/`, and
  the import runs
- **THEN** the photos are imported, and `vest` is a subcategory Claude may answer

#### Scenario: Folder with no imported items

- **WHEN** a subcategory is in the taxonomy file but no item has it yet
- **THEN** the Wardrobe shows no tile for it

#### Scenario: Folder not in the taxonomy file

- **WHEN** photos are put in `wardrobe/upper_body/vest/` but `vest` is not in the taxonomy file, and the import runs
- **THEN** no item is added for them, no Claude call is made for them, and a warning names `upper_body/vest` and the
  number of photos

### Requirement: Tags use a fixed vocabulary

Each item's tags SHALL contain: an item type (a few words), 1 or 2 colour families from the taxonomy file, a pattern
from the taxonomy file, a warmth level from 0 (no warmth role) to 5 (cold, below 3 °C) rated for the item worn on its
own, and a one-sentence description with distinguishing details.

#### Scenario: Tagged item

- **WHEN** a photo is imported
- **THEN** its tags use only values from the taxonomy file

## ADDED Requirements

### Requirement: One taxonomy file

A single taxonomy file in git SHALL define the categories with their subcategories, the colour families with the
shades each covers, and the patterns. The tagger, the import, the labelling and evaluation scripts and the web app
SHALL all read it; none SHALL define these values elsewhere or read them from the folders or the database.

#### Scenario: Prompts unchanged by the move

- **WHEN** the taxonomy is read from the file instead of the folders and code constants
- **THEN** the text of the tagging prompt and of the outfit-photo prompt is exactly the same as before

#### Scenario: A colour added once

- **WHEN** a colour family is added to the taxonomy file
- **THEN** the tagger, the labelling page and the outfit-photo step all accept it, with no other file changed
