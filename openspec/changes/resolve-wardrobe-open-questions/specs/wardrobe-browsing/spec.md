## ADDED Requirements

### Requirement: Grouped by tagged category

The Wardrobe SHALL place each item under the category and subcategory it was tagged with, so it appears where the
outfit-photo matching looks for it. The folder the photo is in SHALL NOT decide where it is shown.

#### Scenario: Tag differs from folder

- **WHEN** an item's photo is in the `tops` folder but the item is tagged as a blazer
- **THEN** the item is listed under Upper body › Blazer and not under Tops

## MODIFIED Requirements

### Requirement: Subcategory tiles with counts

A category with subcategories SHALL show one tile per subcategory with a cover photo and its item count. A
category without subcategories SHALL show its items directly, with no tiles and no back link. The cover photo SHALL
be a photo of one of the subcategory's items; which one may change between visits. The count SHALL read "1 item"
for one item and "N items" otherwise.

#### Scenario: Category with subcategories

- **WHEN** the user chooses Lower body
- **THEN** tiles such as Jeans, Pants and Shorts are shown, each with its number of items

#### Scenario: Category without subcategories

- **WHEN** the user chooses Shoes
- **THEN** the shoe items are listed at once

#### Scenario: One-item subcategory

- **WHEN** a subcategory has exactly one item
- **THEN** its tile reads "1 item", not "1 items"
