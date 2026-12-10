# Spec Delta

## ADDED Requirements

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

When the user sends a photo, the system SHALL first delete every unsaved outfit photo older than 24 hours, whether or
not the new photo turns out to be an outfit. It SHALL NOT delete unsaved photos younger than 24 hours or any saved
outfit file. A failed clean-up SHALL NOT stop the new photo from being analysed.

#### Scenario: Clean-up on the next photo

- **WHEN** the user sends a photo while one unsaved photo is 25 hours old and another is 1 hour old
- **THEN** the 25-hour-old photo is deleted
- **AND** the 1-hour-old photo can still be saved, and every saved outfit's photo and collage are kept

#### Scenario: Clean-up fails

- **WHEN** an old unsaved photo cannot be deleted
- **THEN** the new photo is still analysed and the user sees its result as usual
