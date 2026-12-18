## MODIFIED Requirements

### Requirement: Subcategories follow the user's written rules

When Claude tags a wardrobe photo, it SHALL be given the user's subcategory rules along with the folder names. The
rules SHALL first choose the category, then apply only that category's steps in order: the first step that fits
decides the subcategory. Accessories and dresses have no rules. The rules text SHALL be the same one the outfit-photo
step uses.

#### Scenario: Fleece cardigan

- **WHEN** a striped fleece cardigan in `upper_body/fleece/` is tagged
- **THEN** its subcategory is `fleece`, not `sweater`

#### Scenario: Long raincoat

- **WHEN** a knee-length belted PU raincoat in `upper_body/raincoat/` is tagged
- **THEN** its subcategory is `raincoat`, not `coat`: the fabric step comes before length

#### Scenario: Sleeveless knit top

- **WHEN** a sleeveless ribbed knit top in `upper_body/tops/` is tagged
- **THEN** its subcategory is `tops`, not `sweater`

#### Scenario: Knit beanie

- **WHEN** a knit beanie in `accessories/hats/` is tagged
- **THEN** its category is `accessories` and its subcategory is `hats`, not `upper_body/sweater`

#### Scenario: Denim shorts

- **WHEN** denim shorts in `lower_body/shorts/` are tagged
- **THEN** their subcategory is `shorts`, not `jeans`

#### Scenario: Backless clogs

- **WHEN** backless leather clogs in `shoes/sandal/` are tagged
- **THEN** their subcategory is `sandal`

#### Scenario: High-top sneaker

- **WHEN** high-top canvas sneakers in `shoes/sneaker/` are tagged
- **THEN** their subcategory is `sneaker`, not `boots`

#### Scenario: Whole wardrobe

- **WHEN** all wardrobe photos are tagged with the rules, twice
- **THEN** every photo gets its folder's category and subcategory in both runs

#### Scenario: Rules file missing

- **WHEN** the tagger starts and the rules text cannot be read
- **THEN** it stops with an error that names the missing file, and tags nothing
