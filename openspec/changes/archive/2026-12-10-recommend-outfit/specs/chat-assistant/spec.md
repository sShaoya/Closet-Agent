# Spec Delta

## MODIFIED Requirements

### Requirement: Reply to a message

When the user sends a text message, the chat SHALL show it at once, show a busy indicator while waiting, then
show Claude's reply (Markdown supported). Each message SHALL use one Claude call, except a request for today's
outfit, which SHALL use at most 3 (see outfit-recommendation).

#### Scenario: Question about the app

- **WHEN** the user asks "Where can I see how often I wear things?"
- **THEN** a "Thinking…" indicator appears, then a reply that points to the Stats or Wardrobe page

### Requirement: Stay within the app's scope

Claude SHALL only help with using this app (logging an outfit photo; recommending an outfit for today; finding
things on the Wardrobe, Stats and Calendar pages). For anything else it SHALL decline in one or two sentences
without answering any part of it, and say what it can help with. Greetings and thanks SHALL get a short friendly
reply.

#### Scenario: Off-topic question

- **WHEN** the user asks "What's the capital of France?"
- **THEN** the reply declines without naming the city and mentions what the chat can help with

#### Scenario: Outfit question is in scope

- **WHEN** the user asks "what should I wear today?"
- **THEN** the chat recommends an outfit instead of declining

## ADDED Requirements

### Requirement: Show an image in a reply

A reply MAY include one image (a recommended outfit's collage). The image SHALL be shown with the reply text and
SHALL still be shown after reloading the page. Claude SHALL receive only the reply text in later turns.

#### Scenario: Reply with an image

- **WHEN** the reply is a recommended outfit
- **THEN** the collage is shown with the reply text, and it is still there after reloading the page

#### Scenario: Next turn after a recommendation

- **WHEN** the user sends another message after a recommendation
- **THEN** the conversation sent to Claude includes the recommendation's text and no image
