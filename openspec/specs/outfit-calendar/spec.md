# outfit-calendar Specification

## Purpose

Show the user's logged outfits on a month calendar and let them look at a day's collages.
Baseline of Stage 1 (see `docs/ARCHITECTURE.md` §4.3; verified in `docs/baseline-verification.md`, V3).

## Requirements

### Requirement: Month grid

The Calendar page SHALL show one month as a Monday-first grid with weekday headers, the month's title and how many
days have an outfit logged. It SHALL open at the current month. Today's date SHALL be marked "Today".

#### Scenario: Open the calendar

- **WHEN** the user opens Calendar
- **THEN** the current month is shown with the number of days logged and today marked

### Requirement: Logged days show their outfit

A day with at least one outfit SHALL show the first outfit's photo, with "+N" when more outfits were logged that
day, and SHALL be selectable. A day without an outfit SHALL show only its number and SHALL NOT be selectable.

#### Scenario: Day with several outfits

- **WHEN** five outfits were saved on one day
- **THEN** that day shows one photo and "+4"

### Requirement: See a day's collages

Selecting a logged day SHALL open a dialog with that day's collages (one per outfit, numbered when there are
several). The day SHALL be part of the page address. The dialog SHALL close with its close button, the Escape key,
or a tap outside it, returning to the month's address.

#### Scenario: Open and close a day

- **WHEN** the user selects a day with 5 outfits
- **THEN** a dialog shows 5 collages and the address contains that day
- **WHEN** the user closes it in any of the three ways
- **THEN** the dialog closes and the address is the month's again

#### Scenario: Direct link to an empty day

- **WHEN** the address names a day without outfits
- **THEN** no dialog opens

### Requirement: Change month

Previous and next month controls SHALL move between months. A month with nothing logged SHALL say so.

#### Scenario: Empty month

- **WHEN** the user moves to a month with no outfits
- **THEN** the page says no outfits are logged this month

### Requirement: Fits a phone screen

On a phone-sized screen all seven columns and the dialog SHALL fit the screen width without horizontal scrolling.

#### Scenario: Phone

- **WHEN** the calendar is viewed at 390 px wide
- **THEN** nothing overflows horizontally

## Open questions (not requirements)

- A code comment says the month's latest logged day opens by default and shows the items worn. Today the dialog
  opens only when a day is asked for and shows collages only. Which is intended?
- "Today" comes from the server's clock (MST on the dev machine), not Vancouver time.
