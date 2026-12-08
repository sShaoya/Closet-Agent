# wear-stats Specification

## Purpose

Show which wardrobe items the user wears most and least in the current week, month or year, from saved outfits.
Baseline of Stage 1 (see `docs/ARCHITECTURE.md` §4.3; verified in `docs/baseline-verification.md`, V2).

## Requirements

### Requirement: Choose a period

The Stats page SHALL offer Week, Month and Year, defaulting to Week. Week SHALL start on Monday, Month on the
1st, Year on January 1. "Today" and these boundaries SHALL come from the server's clock and time zone. A summary
line SHALL say since when, how many days have an outfit logged, and how many items were not worn in the period.

#### Scenario: Switch to Month

- **WHEN** the user chooses Month
- **THEN** the summary reads "This month (since <Mon> 1) · N days with an outfit logged · M of <total> items not worn"

#### Scenario: Unknown period in the address

- **WHEN** the user opens `/stats?period=xyz`
- **THEN** Week is shown and selected

### Requirement: Count days worn

An item's count SHALL be the number of distinct days in the period with a saved outfit containing it. Two outfits
on the same day SHALL count once.

#### Scenario: Two outfits one day

- **WHEN** an item is in two outfits saved on the same day
- **THEN** its count for that period is 1

### Requirement: Most worn

The page SHALL list up to 5 items worn in the period, highest count first, ties broken by most recently worn. If
nothing was worn in the period it SHALL say so and suggest logging an outfit from the chat.

#### Scenario: Year with outfits

- **WHEN** the user views Year and outfits were saved this year
- **THEN** the top 5 match the saved outfits' items and counts

#### Scenario: Empty period

- **WHEN** no outfit was saved in the period
- **THEN** the Most worn section says no outfits are logged yet

### Requirement: Least worn, spread across categories

The page SHALL list 5 items with the lowest counts. Among items with the same count, it SHALL take one per
category in turn, each category's longest-unworn item first (never worn first). If more than 5 items were not worn
in the period, it SHALL say how many more below the list.

#### Scenario: Nothing worn yet

- **WHEN** every item has count 0
- **THEN** the 5 rows come from different categories

#### Scenario: More than 5 not worn

- **WHEN** 7 items were not worn in the period
- **THEN** below the 5 rows it reads "…and 2 more items not worn in this period."

### Requirement: Open an item in the Wardrobe

Each ranked row SHALL show rank, photo, name, subcategory, last worn date (all time) and count, and SHALL open
that item's subcategory in the Wardrobe.

#### Scenario: Open a row

- **WHEN** the user chooses a ranked item
- **THEN** the Wardrobe opens at that item's subcategory
