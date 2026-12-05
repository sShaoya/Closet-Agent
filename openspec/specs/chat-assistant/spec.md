# chat-assistant Specification

## Purpose

A chat with Claude about using the app: where to find things, and the entry point for logging an outfit photo.
Baseline of Stage 1 (see `docs/ARCHITECTURE.md` §4.2; verified in `docs/baseline-verification.md`, V5).

## Requirements

### Requirement: Welcome in an empty chat

An empty chat SHALL show a welcome message, and Send SHALL be disabled until the user types text or attaches a photo.

#### Scenario: First visit

- **WHEN** the user opens Chat with no history
- **THEN** the welcome text is shown and Send is disabled

### Requirement: Reply to a message

When the user sends a text message, the chat SHALL show it at once, show a busy indicator while waiting, then
show Claude's reply (Markdown supported). Each message SHALL use one Claude call.

#### Scenario: Question about the app

- **WHEN** the user asks "Where can I see how often I wear things?"
- **THEN** a "Thinking…" indicator appears, then a reply that points to the Stats or Wardrobe page

### Requirement: Stay within the app's scope

Claude SHALL only help with using this app (logging an outfit photo; finding things on the Wardrobe, Stats and
Calendar pages). For anything else it SHALL decline in one or two sentences without answering any part of it, and
say what it can help with. Greetings and thanks SHALL get a short friendly reply.

#### Scenario: Off-topic question

- **WHEN** the user asks "What's the capital of France?"
- **THEN** the reply declines without naming the city and mentions what the chat can help with

### Requirement: Keep the conversation across reloads

The conversation SHALL be kept in the browser and SHALL survive reloading and switching pages. What Claude
receives next turn SHALL include earlier messages, with photos summarised as text and error notes left out.

#### Scenario: Come back to Chat

- **WHEN** the user sends a message, opens another page, and returns to Chat
- **THEN** the earlier question and reply are still shown

### Requirement: Start a new chat

Once there is at least one message, a New chat button SHALL clear the conversation, both what is shown and what
Claude receives.

#### Scenario: New chat

- **WHEN** the user taps New chat
- **THEN** the welcome text returns and no earlier messages remain

### Requirement: Show failures without corrupting the conversation

If the server or Claude fails, the chat SHALL show the error as a distinct (red) message, and the conversation
sent to Claude SHALL stay as it was before the failed message.

#### Scenario: Server error

- **WHEN** sending a message fails
- **THEN** a red error message appears
- **AND** the next message is sent with the same earlier conversation as before the failure

## Open questions (not requirements)

- Is declining everything off-topic a lasting requirement, or the current policy until more features exist?
- The reply tells desktop users to "open the menu (top left)", but on desktop the menu is always visible. Wording to fix later?
- The error behaviour above has unit tests but has never been checked in the running app.
