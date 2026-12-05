# wardrobe-browsing Specification

## Purpose

Let the user browse every wardrobe item by category and subcategory, with how often and when each was last worn.
Baseline of Stage 1 (see `docs/ARCHITECTURE.md` §4.3; verified in `docs/baseline-verification.md`, V1).

## Requirements

### Requirement: Browse by category

The Wardrobe page SHALL show one tab per category in the order Upper body, Lower body, Dress, Shoes,
Accessories (other categories after, alphabetically), with the current tab highlighted.

#### Scenario: Open the Wardrobe

- **WHEN** the user opens Wardrobe
- **THEN** the five tabs are shown and the first category is selected

### Requirement: Subcategory tiles with counts

A category with subcategories SHALL show one tile per subcategory with a cover photo and its item count. A
category without subcategories SHALL show its items directly, with no tiles and no back link.

#### Scenario: Category with subcategories

- **WHEN** the user chooses Lower body
- **THEN** tiles such as Jeans, Pants and Shorts are shown, each with its number of items

#### Scenario: Category without subcategories

- **WHEN** the user chooses Shoes
- **THEN** the shoe items are listed at once

### Requirement: Item cards with wear history

A subcategory SHALL list its items with a heading showing the count. Each card SHALL show the item's photo,
name, colour families, warmth, and either how many days it was worn and when it was last worn, or that it has
not been worn yet. Wear counts SHALL be distinct days with a saved outfit containing the item.

#### Scenario: Open a subcategory

- **WHEN** the user opens the Jeans tile
- **THEN** the heading shows the number of jeans, matching the wardrobe data
- **AND** each card reads "Worn N× · last <date>" or "Not worn yet"

### Requirement: Back to the tiles

From a subcategory's items the user SHALL be able to return to that category's tiles.

#### Scenario: Back

- **WHEN** the user chooses the back link above the heading
- **THEN** the category's tiles are shown again

### Requirement: Shareable addresses

The category and subcategory SHALL be part of the page address, so a link opens the same view.

#### Scenario: Direct link

- **WHEN** the user opens `/wardrobe?category=lower_body&subcategory=jeans`
- **THEN** the Jeans items are shown

## Open questions (not requirements)

- Items are grouped by Claude's predicted category, not by the folder the photo is in (the folder is the ground
  truth). Which should the page use?
- Cover photos are picked at random on each visit. Required, or just a choice?
- A one-item tile reads "1 items" (known defect; the wording is not a requirement).
