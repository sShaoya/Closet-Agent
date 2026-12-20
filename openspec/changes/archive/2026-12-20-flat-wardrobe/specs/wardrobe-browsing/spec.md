## REMOVED Requirements

### Requirement: Grouped by tagged category

**Reason**: Its wording compared the tag with the folder a photo is in; photos no longer have folders.
**Migration**: Replaced by "Grouped by Claude's tags".

## ADDED Requirements

### Requirement: Grouped by Claude's tags

The Wardrobe SHALL place each item under the category and subcategory Claude tagged it with, the same values the
outfit-photo matching looks in. Nothing else (not the photo's file name, not the hand labels) SHALL decide where an item
is shown.

#### Scenario: Blazer

- **WHEN** an item is tagged Upper body › Blazer
- **THEN** it is listed under Upper body › Blazer and in no other tile
