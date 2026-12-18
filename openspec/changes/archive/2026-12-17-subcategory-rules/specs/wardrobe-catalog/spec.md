## ADDED Requirements

### Requirement: Subcategories follow the user's written rules

When Claude tags a wardrobe photo, it SHALL be given the user's subcategory rules along with the folder names. Tops:
fabric or function first (down, fleece, rainjacket, blazer, sweater = knitted), then length (jacket short, coat
long). Shoes: shape first (boots, sandal, running_shoes, sneaker), every other low-cut closed leather shoe is
leather_shoes. Anything ending above the knee is shorts. The rules text SHALL be the same one the outfit-photo step uses.

#### Scenario: Fleece cardigan

- **WHEN** a striped fleece cardigan in `upper_body/fleece/` is tagged
- **THEN** its subcategory is `fleece`, not `sweater`

#### Scenario: Denim shorts

- **WHEN** denim shorts in `lower_body/shorts/` are tagged
- **THEN** their subcategory is `shorts`, not `jeans`

#### Scenario: Backless clogs

- **WHEN** backless leather clogs in `shoes/sandal/` are tagged
- **THEN** their subcategory is `sandal`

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
