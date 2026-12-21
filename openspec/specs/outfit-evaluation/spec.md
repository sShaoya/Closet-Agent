# outfit-evaluation Specification

## Purpose

Measure how well outfit detection finds the worn items in an outfit photo, against the user's labeled photos: where
mistakes happen, how much a run costs, and an honest score on photos that tuning never used.

## Requirements

### Requirement: Outfit photos are split once into dev and test

Each labeled outfit photo SHALL belong to exactly one set, dev or test, recorded with its label. The split SHALL be
made once and then never change by itself. The photos saved in the app SHALL be in dev. The other photos SHALL be
divided so dev and test have a similar mix of subcategories, and the same split SHALL come out every time the split
is computed from the same labels. A photo labeled after the split SHALL go to test.

#### Scenario: First split

- **WHEN** the split is made for the 31 labeled photos
- **THEN** every photo has a set, the 7 app photos are in dev, and dev and test each hold about half the photos

#### Scenario: Split already made

- **WHEN** the split is asked for again while photos already have a set
- **THEN** it refuses and changes nothing

### Requirement: The eval runs the app's detection on a fixed wardrobe without saving anything

An eval run SHALL apply the same detection steps the app uses (list the worn pieces, choose look-alikes, pick the
matching item) to every photo of the chosen set, using a saved snapshot of the wardrobe. It SHALL NOT write to the
cloud database or cloud storage, create drafts, or save outfits. The model SHALL be selectable, Haiku by default.

#### Scenario: Dev run with Haiku

- **WHEN** the eval is run on dev with no model given
- **THEN** every dev photo is analysed with Haiku and the run's answers are saved locally

#### Scenario: Nothing is saved to the app's data

- **WHEN** a run finishes
- **THEN** the cloud items, outfits and photos are unchanged, and no draft was created

#### Scenario: One photo fails

- **WHEN** a Claude call fails for one photo
- **THEN** that photo is recorded as failed, the other photos are still scored, and the report counts the failure

### Requirement: The report shows overall scores and where items are lost

For a run, the report SHALL show: recall (worn items the app found) and precision (suggested items that were worn),
with counts; dollars and seconds per photo; for each worn item, whether step 1 named a piece with the item's
subcategory and main colour, whether the item was among the look-alikes and at which place, and whether it was
picked; how many worn items no piece accounted for; and how often picks were right at each confidence level.

#### Scenario: Wrong colour pushes the item out

- **WHEN** a worn black jeans item is named "blue jeans" in step 1 and is not among the look-alikes
- **THEN** the report counts it as a colour disagreement in step 1 and as not among the look-alikes in step 2

#### Scenario: Right item in the list, wrong pick

- **WHEN** the worn item is among the look-alikes but another item is picked
- **THEN** the report counts it as among the look-alikes and not picked, and the other item lowers precision

### Requirement: The test report separates items never seen in dev

On test, the report SHALL also show recall for the worn items that appear in no dev photo.

#### Scenario: Item only in test

- **WHEN** a test photo contains an item worn in no dev photo
- **THEN** it counts in both the test recall and the never-seen-in-dev recall

### Requirement: A saved run can be scored again for free

Scoring a saved run SHALL make no Claude calls.

#### Scenario: Re-score

- **WHEN** a saved run is scored again
- **THEN** the same report is printed without calling Claude
