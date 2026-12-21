## MODIFIED Requirements

### Requirement: One taxonomy file

A single taxonomy file in git SHALL define the categories with their subcategories, the colour families with the
shades each covers, the patterns, and the rules Claude follows to choose a subcategory and colours. The tagger, the
import, the labelling and evaluation scripts and the web app SHALL all read it; none SHALL define these values or
rules elsewhere or read them from the folders or the database.

#### Scenario: Prompts unchanged by the move

- **WHEN** the taxonomy is read from the file instead of the folders and code constants
- **THEN** the text of the tagging prompt and of the outfit-photo prompt is exactly the same as before

#### Scenario: A colour added once

- **WHEN** a colour family is added to the taxonomy file
- **THEN** the tagger, the labelling page and the outfit-photo step all accept it, with no other file changed

#### Scenario: Rules moved into the taxonomy file

- **WHEN** the subcategory rules and the colour rule are read from the taxonomy file instead of their old places
- **THEN** the text of the wardrobe tagging prompt is exactly the same as before, so no item needs tagging again
