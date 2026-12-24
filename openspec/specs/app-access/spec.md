# app-access Specification

## Purpose

Decide who may use the app once it is reachable from the internet: only the one signed-in user, so nobody else can
see the wardrobe or spend Claude API money.

## Requirements

### Requirement: Sign in with email and password

The cloud app SHALL have a sign-in page asking for email and password. A correct pair SHALL open the Chat page and
keep the user signed in on that browser across visits. A wrong pair SHALL show "Wrong email or password." and stay
on the sign-in page. There SHALL be no way to create an account from the app.

#### Scenario: Correct sign-in

- **WHEN** the user enters their email and password and taps Sign in
- **THEN** the Chat page opens
- **AND** reopening the app later on the same phone shows the Chat page without asking again

#### Scenario: Wrong password

- **WHEN** the user enters a wrong password
- **THEN** the page shows "Wrong email or password." and stays on the sign-in page

#### Scenario: No sign-up

- **WHEN** someone looks for a way to create an account on the sign-in page
- **THEN** there is none

### Requirement: Nothing works without signing in

In the cloud app, every page SHALL send a visitor who is not signed in to the sign-in page, and every API request
without a valid session SHALL be refused with status 401 and no data, before any database read, file read or Claude
call.

#### Scenario: Page without a session

- **WHEN** a visitor who isn't signed in opens `/wardrobe`
- **THEN** they are sent to the sign-in page

#### Scenario: API without a session

- **WHEN** a request without a session is sent to `/api/chat` or `/api/photos/...`
- **THEN** it gets status 401, no wardrobe data or photo, and no Claude call is made

### Requirement: Sign out from the menu

The menu SHALL have a Sign out item in the cloud app. Signing out SHALL end the session on that browser and show the
sign-in page.

#### Scenario: Sign out

- **WHEN** the user taps Sign out in the menu
- **THEN** the sign-in page shows
- **AND** opening `/calendar` afterwards sends them to the sign-in page

### Requirement: No sign-in on local runs

When the app runs on the Mac (dev server, e2e tests, verify skill), sign-in SHALL be off: pages open directly, and
the menu SHALL NOT show Sign out. The cloud app SHALL refuse to start if any of its required settings (sign-in, data or Claude key) is missing, rather
than run without sign-in.

#### Scenario: Local dev

- **WHEN** the user starts the app on the Mac with `./dev.sh` and opens `/wardrobe`
- **THEN** the Wardrobe page shows without a sign-in page

#### Scenario: Cloud settings missing

- **WHEN** the cloud container starts without one of its required settings (sign-in, data or Claude key)
- **THEN** it stops with an error naming the missing settings and serves no pages
