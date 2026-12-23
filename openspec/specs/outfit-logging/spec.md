# outfit-logging Specification

## Purpose

Let the user record what they wore from one photo: Claude finds the pieces and suggests matching wardrobe items,
the user confirms them, and the app saves the outfit with a collage. Baseline of Stage 1. Last in-app proof: 2026-11-20.

## Requirements

### Requirement: Attach a photo before sending

The user SHALL be able to attach one photo of their outfit in the chat, see a preview, remove it, and add an
optional note. Nothing SHALL be sent until the user taps Send.

#### Scenario: Attach and remove

- **WHEN** the user attaches a photo
- **THEN** a preview with a remove button is shown and no request is made
- **WHEN** the user removes it
- **THEN** the preview disappears and nothing has been sent

### Requirement: Reject photos that are not an outfit

The system SHALL check that a person wearing an outfit is the main subject of the photo. If not, it SHALL reply
with a short, kind message and SHALL NOT show a review card or save an outfit. The photo SHALL still be kept for 24
hours so the user can open it.

#### Scenario: Product photo

- **WHEN** the user sends a photo of clothes on a hanger, a product shot, or a landscape
- **THEN** Claude replies kindly asking for a photo of them wearing the outfit
- **AND** no review card appears and no outfit is saved
- **AND** tapping the photo in the chat opens it

### Requirement: Suggest wardrobe matches for each worn piece

For an outfit photo, the system SHALL list each clearly visible worn piece and, for each, suggest the matching
item from the user's wardrobe or say it was not found. A wardrobe item SHALL be suggested for at most one piece.

#### Scenario: Pieces found

- **WHEN** the user sends a photo of themselves wearing wardrobe items
- **THEN** a review card shows one row per detected piece with what was seen and the suggested item, or "not found"

#### Scenario: Same item matched twice

- **WHEN** two detected pieces would match the same wardrobe item
- **THEN** only one of them is suggested that item

### Requirement: The user confirms the pieces before anything is saved

Each row of the review card SHALL let the user confirm the suggestion, change it to another wardrobe item, or
remove the row, and the user SHALL be able to add a missing item. The collage action SHALL stay disabled until
every remaining row is confirmed.

#### Scenario: Change a suggestion

- **WHEN** the user chooses Change on a row
- **THEN** an item picker opens on the piece's own subcategory (for example Jeans), with the closest matches first
- **AND** under "All" the closest matches come first, then the rest of the wardrobe
- **AND** the chosen item replaces the suggestion

#### Scenario: Add a missing item

- **WHEN** the user chooses "+ Add a missing item" and picks a wardrobe item
- **THEN** a new row with that item is added, already confirmed

#### Scenario: Collage blocked until all confirmed

- **WHEN** at least one row is not confirmed
- **THEN** Make collage is disabled and shows how many rows are left to confirm

### Requirement: Save the outfit with a collage

When the user makes the collage, the system SHALL crop the photo to the person on the app's own server (the photo is
not sent to any outside service for this step), build a collage of the photo next to the confirmed items, save the
outfit with those items for the date given with the save request (today if no valid date is given), and show the
collage and a list of the saved pieces in the chat. The saved outfit SHALL
count towards wear statistics and appear in the calendar.

#### Scenario: Collage saved

- **WHEN** every row is confirmed and the user taps Make collage
- **THEN** the chat shows the collage and "Saved your outfit for <date> with N pieces" with the list
- **AND** the outfit and exactly the confirmed items are stored for that date

#### Scenario: No date given

- **WHEN** a save request comes without a date, or with one that is not YYYY-MM-DD
- **THEN** the outfit is saved for today

#### Scenario: Nothing picked

- **WHEN** the user removes every row
- **THEN** Make collage stays disabled
- **AND** if a save request with no items reaches the server anyway, nothing is saved and the user is asked to pick at least one item

### Requirement: Collage falls back to the full photo

If cropping the photo to the person fails, the collage SHALL use the full photo, and the outfit SHALL still be
saved. The user SHALL NOT be told.

#### Scenario: Crop fails

- **WHEN** cropping to the person fails while making the collage
- **THEN** the collage shows the full photo and the outfit is saved as usual

### Requirement: Keep Claude calls bounded

Analysing one photo SHALL use one Claude call to find the pieces plus at most one call per detected piece to match
it (none for a piece with no similar wardrobe items); saving the outfit SHALL use no Claude calls.

#### Scenario: Cost of one photo

- **WHEN** a photo with N detected pieces is logged and saved
- **THEN** at most 1 + N Claude calls were made (exactly 1 + N when every piece has similar wardrobe items)

### Requirement: An unsaved outfit photo expires after 24 hours

An outfit photo that has been analysed but not saved SHALL stay usable for 24 hours, measured by the server's clock.
After that, Make collage SHALL reply "This outfit photo has expired. Please send it again." and SHALL save no outfit
and write no outfit files.

#### Scenario: Collage within 24 hours

- **WHEN** the user taps Make collage on a photo sent less than 24 hours ago
- **THEN** the outfit is saved as usual

#### Scenario: Collage after 24 hours

- **WHEN** the user taps Make collage on a photo sent more than 24 hours ago
- **THEN** the chat shows "This outfit photo has expired. Please send it again."
- **AND** no outfit is saved and no outfit photo or collage file is written

### Requirement: Expired outfit photos are deleted when the next photo is sent

When the user sends a photo, the system SHALL first delete every kept sent photo older than 24 hours, whether it
was an outfit or not, saved or not, and whether or not the new photo turns out to be an outfit. It SHALL NOT delete
kept photos younger than 24 hours or any saved outfit's photo or collage. A failed clean-up SHALL NOT stop the new
photo from being analysed.

#### Scenario: Clean-up on the next photo

- **WHEN** the user sends a photo while one unsaved photo is 25 hours old and another is 1 hour old
- **THEN** the 25-hour-old photo is deleted
- **AND** the 1-hour-old photo can still be saved, and every saved outfit's photo and collage are kept

#### Scenario: Kept copy of a saved outfit

- **WHEN** the user sends a photo while the kept copy of an outfit saved yesterday is 25 hours old
- **THEN** that kept copy is deleted, and the saved outfit's photo and collage are kept

#### Scenario: Clean-up fails

- **WHEN** an old unsaved photo cannot be deleted
- **THEN** the new photo is still analysed and the user sees its result as usual

### Requirement: Worn pieces get their type by the wardrobe's rules

When an outfit photo is analysed, Claude SHALL choose each worn piece's type with the same subcategory rules the
wardrobe tagger uses, so a piece is looked for among wardrobe items of the subcategory the wardrobe gave it. The
number of Claude calls per photo SHALL not change.

#### Scenario: Fleece cardigan in an outfit photo

- **WHEN** the user sends a photo of themselves wearing their striped fleece cardigan
- **THEN** the piece's type is `upper_body/fleece`, and the fleece cardigan is among its suggested matches

#### Scenario: Same rules on both sides

- **WHEN** the rules text is changed
- **THEN** both the wardrobe tagging prompt and the outfit-photo prompt contain the new text, word for word

#### Scenario: Saved outfits still match

- **WHEN** the photos of the user's saved outfits are analysed again with the rules
- **THEN** at least 30 of the 32 confirmed pieces get a type equal to their item's subcategory (accepted
  2026-12-17: 31/32 with the rules, 32/32 without; a partly visible accessory may be missed, issue #20)

### Requirement: Worn pieces get their colours by the wardrobe's colour standard

When an outfit photo is analysed, Claude SHALL be given the same colour rule and the same meaning of each colour
family (the shades it covers) that the wardrobe tagger uses, so a worn piece gets the colours its wardrobe item was
tagged with. The number of Claude calls per photo SHALL not change.

#### Scenario: Same colour standard on both sides

- **WHEN** the colour rule or a colour family's shades are changed in the taxonomy file
- **THEN** both the wardrobe tagging prompt and the outfit-photo prompt contain the new text, word for word

#### Scenario: Navy counts as blue

- **WHEN** the user wears a navy coat tagged `blue` in the wardrobe
- **THEN** the worn piece's main colour is `blue`

#### Scenario: Measured before and after

- **WHEN** the dev outfit photos are evaluated with Haiku before and after this change
- **THEN** every score is compared with two runs on each side, because one run can differ from the next by about 4
  items (accepted 2026-12-20: recall 39, 39 before and 36, 40 after, within the noise; precision 68–72% → 73–77%;
  main colour right among the pieces step 1 saw unchanged at 76–78%; step 1 saw about 4 fewer pieces)

### Requirement: Look-alikes come from the whole category

For each worn piece, the wardrobe items compared with it (its look-alikes) SHALL be up to 16 items of its
subcategory, then other items of its category until there are 12; a subcategory's own items SHALL never be dropped to
make room. Within each part, items with the piece's main colour SHALL come first, then items sharing any colour. A
category with no wardrobe items SHALL give no look-alikes and no matching call.

#### Scenario: The subcategory was named wrong

- **WHEN** a worn pair of boots is named "dress shoes" and the wardrobe has 3 dress shoes, 5 boots and no other shoes
- **THEN** its look-alikes are the 3 dress shoes followed by the 5 boots, so the boots can still be suggested

#### Scenario: A large subcategory

- **WHEN** a worn black bag is compared and the wardrobe has 16 bags, 4 of them black, and some hats
- **THEN** its look-alikes are all 16 bags with the 4 black ones first, and no hat (a subcategory of 15 gives 15)

#### Scenario: A very large subcategory

- **WHEN** a worn piece's subcategory has 30 items
- **THEN** its look-alikes are the 16 of them most similar in colour

#### Scenario: A category without subcategories

- **WHEN** a worn dress is compared and the wardrobe has 2 dresses
- **THEN** its look-alikes are those 2 dresses

#### Scenario: Nothing of that category

- **WHEN** a worn piece's category has no wardrobe items
- **THEN** it has no look-alikes, no matching call is made, and it shows as "not found"

### Requirement: Open a sent photo at full size

Once the server has replied to a photo the user sent in the chat, tapping that photo SHALL open it in a new tab at up
to 1568 px on its longer side, for 24 hours after it was sent, whether or not it was an outfit and whether or not the
outfit was saved. After 24 hours, the tab SHALL show "This photo has expired" and the small photo SHALL stay in the
chat. Opening a photo SHALL make no Claude calls.

#### Scenario: Open an outfit photo

- **WHEN** the user taps an outfit photo they sent an hour ago
- **THEN** a new tab shows that photo, sharper and larger than in the chat

#### Scenario: Open after saving the outfit

- **WHEN** the user taps the photo of an outfit they saved with Make collage, less than 24 hours after sending it
- **THEN** the photo opens

#### Scenario: Open a photo that isn't an outfit

- **WHEN** the user taps a photo of a landscape they sent an hour ago
- **THEN** the photo opens

#### Scenario: Open after reloading the page

- **WHEN** the user reloads the chat and taps a photo they sent an hour ago
- **THEN** the photo opens

#### Scenario: Open after 24 hours

- **WHEN** the user taps a photo they sent more than 24 hours ago
- **THEN** the new tab shows "This photo has expired"
- **AND** the small photo is still shown in the chat

#### Scenario: Sending failed

- **WHEN** sending a photo failed (no connection or a server error)
- **THEN** tapping its photo in the chat opens nothing

### Requirement: Saving an outfit is safe to repeat

When the same Make collage request (same photo, same items, same date) reaches the server more than once, including
twice at the same moment, the system SHALL save one outfit and SHALL return that outfit to every request. Items
SHALL be compared as a set: order and repeats do not matter.

#### Scenario: Sent again after it was saved

- **WHEN** a Make collage request for a photo whose outfit is already saved arrives again with the same items and date
- **THEN** the reply is the outfit already saved
- **AND** no second outfit is stored

#### Scenario: Two requests at the same moment

- **WHEN** two identical Make collage requests for the same photo arrive at the same moment
- **THEN** both replies are the same outfit
- **AND** exactly one outfit is stored

### Requirement: A different repeat is refused

When a Make collage request arrives for a photo whose outfit is already saved, but with different items or a
different date, the system SHALL reply with an error and SHALL NOT save or change any outfit.

#### Scenario: Different items

- **WHEN** a request for an already saved photo arrives with other items
- **THEN** the reply is "This photo was already saved with different items"
- **AND** the saved outfit is unchanged and no outfit is added

#### Scenario: Different date

- **WHEN** a request for an already saved photo arrives with the same items but another date
- **THEN** the reply is "This photo was already saved with a different date"
- **AND** the saved outfit is unchanged and no outfit is added
