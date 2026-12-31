## ADDED Requirements

### Requirement: Leave out what the user does not want

When the user says what they do not want to wear, by type, color or pattern, the outfit MUST NOT contain any item that
matches. Code SHALL remove the matching items before Claude chooses. A rule with several parts removes an item only if
all parts match; with several rules, one match is enough. A color matches any of the item's color tags, and shoes and
accessories count too.

#### Scenario: No jeans

- **WHEN** the user sends "What should I wear today? No jeans"
- **THEN** the outfit has no jeans, and Claude was never offered any

#### Scenario: No jeans and no black

- **WHEN** the user does not want jeans and does not want black
- **THEN** the outfit has no jeans, and no item with black in its color tags, shoes and bags included

#### Scenario: No black jeans

- **WHEN** the user does not want black jeans
- **THEN** black jeans are left out, and blue jeans and black shoes can still be chosen

#### Scenario: A word that covers several types

- **WHEN** the user does not want a blue jacket
- **THEN** blue items of type jacket, down, raincoat and fleece are all left out

### Requirement: Show the rules that were used

When rules were used, the reply SHALL start with them, written from the tags that the code used.

#### Scenario: Rules in the reply

- **WHEN** an outfit is recommended with the rules no jeans and no black
- **THEN** the reply starts with "No jeans, no black."

#### Scenario: No rules

- **WHEN** the user only asks what to wear today
- **THEN** the reply names no rules

### Requirement: Rules last for one request

Rules SHALL stay while the user improves the same outfit, and SHALL end when the user asks a new question. A word with
no tag SHALL count only for the message that has it.

#### Scenario: Add a rule

- **WHEN** the user got an outfit with "no jeans" and then sends "No black"
- **THEN** the next outfit follows both rules

#### Scenario: A new question

- **WHEN** the user used "no jeans" earlier and now sends "What should I wear today?"
- **THEN** the outfit is chosen with no rules

#### Scenario: Go on after a word with no tag

- **WHEN** the user sent "No jeans, no leather", was told that there is no tag for leather, and then sends "No black"
- **THEN** the next outfit follows no jeans and no black, and the app does not stop at leather again

### Requirement: Never ignore a rule quietly

If a rule can't be applied, the system SHALL say so, SHALL NOT show an outfit and SHALL NOT make further Claude calls.

#### Scenario: A word with no tag

- **WHEN** the user sends "No jeans, no leather"
- **THEN** the reply says that there is no tag for leather, and shows no outfit

#### Scenario: No complete outfit is left

- **WHEN** the user does not want any shoes
- **THEN** the reply names the rule and says that shoes are missing, and shows no outfit

#### Scenario: Claude sends a rule that the code can't use

- **WHEN** Claude's rule is empty or has a tag that does not exist
- **THEN** the reply asks the user to try again, and shows no outfit
