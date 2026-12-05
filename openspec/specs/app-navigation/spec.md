# app-navigation Specification

## Purpose

Let the user move between the app's pages on a computer and on a phone.
Baseline of Stage 1 (verified in `docs/baseline-verification.md`, V4).

## Requirements

### Requirement: Four pages in a menu

The menu SHALL list Chat, Wardrobe, Stats and Calendar, each with an icon, and SHALL highlight the current page.

#### Scenario: Current page highlighted

- **WHEN** the user is on Stats
- **THEN** the Stats entry is highlighted and the other three are not

### Requirement: Sidebar on a computer

On a wide screen the menu SHALL always be visible on the left.

#### Scenario: Desktop

- **WHEN** the user chooses Wardrobe in the sidebar
- **THEN** the Wardrobe page opens and the sidebar stays visible

### Requirement: Drawer on a phone

On a narrow screen a top bar SHALL show a menu button and the current page's name. The menu button SHALL slide the
menu in over a dimmed page. The menu SHALL close when the user chooses a page, taps its close button, or taps the
dimmed page.

#### Scenario: Navigate from the drawer

- **WHEN** the user opens the menu and chooses Calendar
- **THEN** the Calendar page opens, the menu closes, and the top bar reads "Calendar"

#### Scenario: Close without navigating

- **WHEN** the user opens the menu and taps outside it
- **THEN** the menu closes and the page is unchanged
