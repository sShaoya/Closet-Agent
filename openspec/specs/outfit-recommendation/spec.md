# outfit-recommendation Specification

## Purpose

Suggest one complete outfit for today from the user's own wardrobe, based on today's weather in Vancouver and on
what they wore recently, when they ask for it in the chat.

## Requirements

### Requirement: Recommend today's outfit when asked

When the user asks the chat what to wear today, the system SHALL reply with one outfit made only of items from the
user's wardrobe: a collage of the items, a short reason for the choice, and the item names.

#### Scenario: Ask in the chat

- **WHEN** the user sends "what should I wear today?"
- **THEN** the reply shows a collage of the chosen items, a short reason, and the item names

#### Scenario: Only today

- **WHEN** the user asks what to wear tomorrow
- **THEN** the chat says it can only suggest an outfit for today, and no outfit is chosen

### Requirement: Recommend only complete outfits

A recommended outfit SHALL contain a top, a bottom and shoes, or a dress and shoes. Any upper-body item counts as a
top, a coat or jacket included. Accessories MAY be added. If Claude's choice is not complete, the system SHALL say it couldn't put together a complete outfit and
suggest trying again, instead of showing an incomplete one.

#### Scenario: Top, bottom and shoes

- **WHEN** an outfit is recommended without a dress
- **THEN** it has at least one top, one bottom and one pair of shoes

#### Scenario: Dress and shoes

- **WHEN** an outfit is recommended with a dress
- **THEN** it has at least one pair of shoes

#### Scenario: Claude picks an incomplete outfit

- **WHEN** Claude's final choice has no shoes
- **THEN** the reply says it couldn't put together a complete outfit and suggests trying again, with no collage

### Requirement: Fit today's weather in Vancouver

The outfit SHALL be chosen for today's feels-like low and high temperatures in Vancouver, BC, and the reply SHALL
state them. If the weather can't be fetched, the system SHALL say so and SHALL NOT recommend an outfit.

#### Scenario: Weather shown

- **WHEN** an outfit is recommended
- **THEN** the reply mentions today's feels-like low and high temperatures in Vancouver

#### Scenario: Weather unavailable

- **WHEN** the weather service can't be reached
- **THEN** the reply says it couldn't get today's weather and suggests trying again later
- **AND** no further Claude calls are made for this request

### Requirement: Leave out recently worn items

Items in an outfit dated today or either of the two days before SHALL NOT be suggested. If the remaining items
can't make a complete outfit, the system SHALL say what is missing and SHALL NOT make further Claude calls.

#### Scenario: Worn yesterday

- **WHEN** an item is in an outfit saved for yesterday
- **THEN** it is not part of the recommendation

#### Scenario: Worn 3 days ago

- **WHEN** an item was last worn 3 days ago
- **THEN** it may be part of the recommendation

#### Scenario: No unworn shoes

- **WHEN** every pair of shoes was worn in the last 3 days
- **THEN** the reply says no complete outfit can be made and that shoes are missing
- **AND** no further Claude calls are made for this request

### Requirement: Recommendation is only a suggestion

A recommended outfit SHALL NOT be saved as an outfit: it SHALL NOT appear in the Calendar and SHALL NOT change wear
counts in the Wardrobe or Stats.

#### Scenario: Stats unchanged

- **WHEN** an outfit is recommended
- **THEN** the Wardrobe, Stats and Calendar show the same data as before

### Requirement: Keep Claude calls bounded

One recommendation SHALL use at most 3 Claude calls (the chat reply, choosing up to 16 candidates from a text list
of the wardrobe, and picking the outfit from their photos), and SHALL send at most 16 item photos.

#### Scenario: Cost of one recommendation

- **WHEN** the user asks what to wear today and an outfit is recommended
- **THEN** exactly 3 Claude calls were made, and at most 16 item photos were sent to Claude

#### Scenario: No automatic retry

- **WHEN** a check on Claude's answer fails
- **THEN** the reply is an error message and no extra Claude call is made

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
