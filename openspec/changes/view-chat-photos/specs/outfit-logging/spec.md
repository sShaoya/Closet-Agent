## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Reject photos that are not an outfit

The system SHALL check that a person wearing an outfit is the main subject of the photo. If not, it SHALL reply
with a short, kind message and SHALL NOT show a review card or save an outfit. The photo SHALL still be kept for 24
hours so the user can open it.

#### Scenario: Product photo

- **WHEN** the user sends a photo of clothes on a hanger, a product shot, or a landscape
- **THEN** Claude replies kindly asking for a photo of them wearing the outfit
- **AND** no review card appears and no outfit is saved
- **AND** tapping the photo in the chat opens it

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
