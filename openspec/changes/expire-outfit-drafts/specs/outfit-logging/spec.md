# Spec Delta

## ADDED Requirements

### Requirement: Unsaved photos expire after 24 hours

An outfit photo that was analysed but not yet saved (a draft) SHALL expire 24 hours after it was sent. Making the
collage from an expired draft SHALL save nothing and reply "This outfit photo has expired. Please send it again."

#### Scenario: Collage within 24 hours

- **WHEN** the user taps Make collage 23 hours after sending the photo
- **THEN** the outfit is saved as usual

#### Scenario: Collage after 24 hours

- **WHEN** the user taps Make collage more than 24 hours after sending the photo
- **THEN** the chat replies "This outfit photo has expired. Please send it again."
- **AND** no outfit is saved

### Requirement: Old unsaved photos are deleted when a new photo is sent

When the user sends a new outfit photo, the system SHALL first delete every draft older than 24 hours. Drafts
younger than 24 hours and saved outfits SHALL NOT be touched. No scheduled job SHALL be needed.

#### Scenario: Clean-up on the next photo

- **WHEN** a draft is 25 hours old, another is 1 hour old, and the user sends a new outfit photo
- **THEN** the 25-hour-old draft is deleted
- **AND** the 1-hour-old draft and every saved outfit photo and collage are still there
