## MODIFIED Requirements

### Requirement: Browse by category

The Wardrobe page SHALL show one tab per category, in the order of the taxonomy file (today: Upper body, Lower body,
Dress, Shoes, Accessories), with the current tab highlighted. Items tagged with a category the file doesn't list
SHALL still be shown, in a tab after the listed ones.

#### Scenario: Open the Wardrobe

- **WHEN** the user opens Wardrobe
- **THEN** the five tabs are shown in the file's order and the first category is selected

#### Scenario: Reordered file

- **WHEN** the taxonomy file lists Shoes before Dress
- **THEN** the Shoes tab comes before the Dress tab
