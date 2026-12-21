## ADDED Requirements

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
- **THEN** step 1's colour agreement does not drop, and recall and precision do not drop by more than one item
