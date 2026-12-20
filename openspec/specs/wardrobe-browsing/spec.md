# wardrobe-browsing Specification

## Purpose

Let the user browse every wardrobe item by category and subcategory, with how often and when each was last worn.
Baseline of Stage 1.

## Requirements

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

### Requirement: Grouped by tagged category

The Wardrobe SHALL place each item under the category and subcategory it was tagged with, so it appears where the
outfit-photo matching looks for it. The folder the photo is in SHALL NOT decide where it is shown.

#### Scenario: Tag differs from folder

- **WHEN** an item's photo is in the `tops` folder but the item is tagged as a blazer
- **THEN** the item is listed under Upper body › Blazer and not under Tops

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
