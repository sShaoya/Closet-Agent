# Spec Delta

## MODIFIED Requirements

### Requirement: Items come from the photo folders

Wardrobe items SHALL come from photos placed in `wardrobe/<category>/<subcategory>/` (or `wardrobe/<category>/`
for a category without subcategories). The folder tree SHALL define the categories and subcategories. The folder
a photo is in SHALL be kept as its true category, separately from Claude's prediction. The app SHALL take its list
of categories and subcategories from the imported items' folders, so a folder with no imported items is not shown.

#### Scenario: New subcategory folder

- **WHEN** a new subfolder with photos is added under a category and imported
- **THEN** it appears as a subcategory with those items

#### Scenario: Folder with no imported items

- **WHEN** a new subfolder is created but nothing in it has been imported yet
- **THEN** the app's category list doesn't include it

### Requirement: Import tags each new photo once

The import script SHALL tag every photo not yet in the database with Claude and store the tags; photos already
imported SHALL be skipped. The web app SHALL NOT add, edit or delete items. Each new item's photo SHALL be uploaded
to cloud storage before the item is stored; if the upload fails, the item SHALL NOT be stored, so the next import
tries that photo again.

#### Scenario: Re-run the import

- **WHEN** the import is run again with no new photos
- **THEN** no Claude calls are made and no items change

#### Scenario: Photo upload fails

- **WHEN** a new photo is tagged but its upload to cloud storage fails
- **THEN** the script reports the error, stores no item for it, and continues with the next photo
