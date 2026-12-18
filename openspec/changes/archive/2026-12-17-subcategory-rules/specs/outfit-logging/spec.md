## ADDED Requirements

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
