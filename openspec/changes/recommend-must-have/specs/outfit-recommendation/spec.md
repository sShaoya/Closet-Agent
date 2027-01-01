# Spec Delta

## ADDED Requirements

### Requirement: Find the pieces the user wants to wear

When the user names pieces they want to wear, the system SHALL find the matching clothes for each piece by type, color and
pattern, then by the other words in the clothes' names. A color matches any of the item's color tags. Recently worn clothes
count too. If nothing matches one of the pieces, the system SHALL say which one and SHALL NOT show an outfit.

#### Scenario: Several clothes match

- **WHEN** the user owns 6 brown jackets and sends "I want to wear my brown jacket"
- **THEN** the reply shows the pictures of the 6 jackets and asks which one
- **AND** no further Claude calls are made until the user chooses

#### Scenario: A word that only the name has

- **WHEN** the user sends "my brown chore jacket" and one brown jacket has "chore" in its name
- **THEN** only that jacket is found

#### Scenario: No name has the word

- **WHEN** the user sends "my brown leather jacket" and no brown jacket has "leather" in its name
- **THEN** the reply says so and shows all the brown jackets, and the user chooses, even if there is only one

#### Scenario: Nothing matches

- **WHEN** the user sends "my brown jacket and purple boots" and owns no purple boots
- **THEN** the reply says it couldn't find purple boots and asks for other words, and shows no outfit

### Requirement: The user chooses the exact piece

The user SHALL choose one picture for each piece that they named. When every piece has a choice, the system SHALL start the
outfit by itself. A piece with exactly one match SHALL be shown as chosen, with no click needed.

#### Scenario: Click one

- **WHEN** the user clicks the chore jacket among 6 brown jackets
- **THEN** the outfit starts, built around the chore jacket

#### Scenario: Only one match

- **WHEN** only one piece matches the user's words
- **THEN** its picture is shown before the outfit is ready, and the outfit starts with no click

#### Scenario: Two pieces

- **WHEN** the user names a brown jacket and white sneakers, and several clothes match each
- **THEN** there is one row of pictures for each piece, and the outfit starts after both are chosen

#### Scenario: The outfit fails after the choice

- **WHEN** the outfit can't be made after the user's click
- **THEN** the reply says why, and the user can choose again from the same pictures

### Requirement: Ask before using pieces that can't be worn together

When the chosen pieces include two pairs of shoes, two bottoms or two dresses, the system SHALL ask the user whether to use
both before it starts the outfit. The user's answer decides. This check SHALL NOT use a Claude call.

#### Scenario: Use both

- **WHEN** the user chose boots and sneakers, and confirms both
- **THEN** the outfit has the boots and the sneakers

#### Scenario: Choose again

- **WHEN** the user chose boots and sneakers, and wants to choose again
- **THEN** no outfit starts, and the user can pick another piece or remove one

### Requirement: Chosen pieces are always in the outfit

An outfit that is shown SHALL contain every piece that the user chose. Code SHALL check this. If a piece is missing from
Claude's outfit, the system SHALL ask Claude one more time. If it is missing again, the system SHALL say so and SHALL NOT
show an outfit.

#### Scenario: Claude forgets the piece once

- **WHEN** Claude's first outfit doesn't have the chosen jacket and its second one does
- **THEN** the second outfit is shown

#### Scenario: Claude forgets the piece twice

- **WHEN** neither of Claude's two outfits has the chosen jacket
- **THEN** the reply says it couldn't make an outfit with that jacket, and shows no outfit

#### Scenario: Name the chosen pieces

- **WHEN** an outfit is shown for a chosen piece
- **THEN** the reply starts with the name of that piece

### Requirement: A chosen piece wins over the other rules

A chosen piece SHALL be used even if it was worn in the last 3 days, matches something that the user does not want, or does
not suit the weather. The rules SHALL still apply to all other clothes.

#### Scenario: Worn yesterday

- **WHEN** the user chooses a jacket that they wore yesterday
- **THEN** the outfit has that jacket, and no other recently worn item

#### Scenario: My black jacket, but no other black

- **WHEN** the user chooses a black jacket and does not want black
- **THEN** the outfit has that jacket, and no other item with black in its color tags

### Requirement: Chosen pieces last for one request

Chosen pieces SHALL stay while the user improves the same outfit, without asking again, and SHALL end when the user asks a
new question.

#### Scenario: Add a rule

- **WHEN** the user got an outfit with the chore jacket and then sends "No jeans"
- **THEN** the next outfit has the chore jacket and no jeans, and the user doesn't choose the jacket again

#### Scenario: A new question

- **WHEN** the user chose the chore jacket earlier and now sends "What should I wear today?"
- **THEN** the outfit is chosen with no required piece

## MODIFIED Requirements

### Requirement: Leave out recently worn items

Items in an outfit dated today or either of the two days before SHALL NOT be suggested, except a piece that the user chose
for this outfit. If the remaining items can't make a complete outfit, the system SHALL say what is missing and SHALL NOT make
further Claude calls.

#### Scenario: Worn yesterday

- **WHEN** an item is in an outfit saved for yesterday, and the user did not choose it
- **THEN** it is not part of the recommendation

#### Scenario: Worn 3 days ago

- **WHEN** an item was last worn 3 days ago
- **THEN** it may be part of the recommendation

#### Scenario: No unworn shoes

- **WHEN** every pair of shoes was worn in the last 3 days
- **THEN** the reply says no complete outfit can be made and that shoes are missing
- **AND** no further Claude calls are made for this request

### Requirement: Keep Claude calls bounded

One recommendation SHALL use at most 3 Claude calls (the chat reply, choosing up to 16 candidates from a text list
of the wardrobe, and picking the outfit from their photos), plus at most one more when Claude's outfit lacks a piece that the
user chose. Each call SHALL send at most 16 item photos.

#### Scenario: Cost of one recommendation

- **WHEN** the user asks what to wear today and an outfit is recommended
- **THEN** exactly 3 Claude calls were made, and at most 16 item photos were sent to Claude

#### Scenario: Cost with a chosen piece

- **WHEN** the user chose a piece and Claude's first outfit has it
- **THEN** exactly 3 Claude calls were made, the chat reply included

#### Scenario: No automatic retry

- **WHEN** a check on Claude's answer fails for any reason other than a missing chosen piece
- **THEN** the reply is an error message and no extra Claude call is made

### Requirement: Leave out what the user does not want

When the user says what they do not want to wear, by type, color or pattern, the outfit MUST NOT contain any item that
matches, except a piece that the user chose for this outfit. Code SHALL remove the matching items before Claude chooses. A
rule with several parts removes an item only if all parts match; with several rules, one match is enough. A color matches any
of the item's color tags, and shoes and accessories count too.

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
