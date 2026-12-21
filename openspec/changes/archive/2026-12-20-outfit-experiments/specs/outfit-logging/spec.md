## ADDED Requirements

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
