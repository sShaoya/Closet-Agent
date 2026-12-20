## ADDED Requirements

### Requirement: Item photos show their latest version

After the import updates an item's photo, the Wardrobe and Stats pages SHALL show the new photo the next time the
page is loaded, without waiting for any saved copy to expire, and outfit-photo matching SHALL compare against the new
photo. Chat review cards, which are saved on the phone, SHALL show the new photo within a day. A photo that has not
changed MAY be kept by the browser for a long time on the Wardrobe and Stats pages.

#### Scenario: Replaced coat photo

- **WHEN** the import has uploaded a new photo for item 138 and the user reloads the Wardrobe page on a phone that
  showed the old photo earlier the same day
- **THEN** the coat card shows the new photo

#### Scenario: Unchanged photo

- **WHEN** the user opens the Wardrobe page again a week later and item 138's photo has not changed
- **THEN** the phone shows its saved copy without downloading the photo again

#### Scenario: Chat card saved before the photo was replaced

- **WHEN** a review card saved last week shows item 138 and the coat photo is replaced today
- **THEN** the card shows the old photo for at most a day, then the new one
