# cloud-hosting Specification

## Purpose

Say where the app and its data live: in the cloud, reachable from the user's phone on any network, with the cloud as
the only copy of the data, at close to no hosting cost, while local runs on the Mac stay separate from it.

## Requirements

### Requirement: Usable from the phone on any network

The app SHALL be served over HTTPS at a fixed web address that works from a phone on mobile data or any Wi-Fi,
without the user's Mac being on. Every page and feature that works on the Mac (chat, outfit photo logging,
recommendations, Wardrobe, Stats, Calendar) SHALL work there.

#### Scenario: Phone on mobile data

- **WHEN** the Mac is off and the user opens the app's address on their phone over mobile data and signs in
- **THEN** the Chat page opens and the user can log an outfit photo and see it on the Calendar

### Requirement: Idle app wakes on first visit

The app SHALL stop running when nobody uses it, so it costs nothing while idle, and SHALL start again on the next
visit. The first page after an idle stop MAY take longer (target: under 30 seconds); it SHALL then load normally.

#### Scenario: First visit after a night

- **WHEN** nobody used the app overnight and the user opens it in the morning
- **THEN** the page loads, possibly after a wait, and shows the same data as the night before

### Requirement: Data survives stops and deploys

Items, outfits, photos and collages SHALL be kept in the cloud and SHALL stay the same after the app stops when idle,
restarts or is redeployed. An outfit photo that was analysed but not yet saved SHALL stay usable for its 24 hours
even if the app stopped and restarted in between.

#### Scenario: Deploy keeps data

- **WHEN** a new version is deployed
- **THEN** the Wardrobe, Stats and Calendar show the same items and outfits as before

#### Scenario: Draft across an idle stop

- **WHEN** the user sends an outfit photo, the app stops while idle, and the user taps Make collage an hour later
- **THEN** the outfit is saved with its collage

### Requirement: One-time move keeps every record

A one-time move SHALL copy every item, outfit and outfit–item link from the Mac's database to the cloud with the
same ids, and every wardrobe photo, outfit photo and collage to cloud storage. It SHALL refuse to run when the cloud
already has items or outfits, and SHALL NOT change the Mac's database or photo files. It SHALL print the counts it
read and wrote.

#### Scenario: Move into an empty cloud

- **WHEN** the move runs with 183 items and 6 outfits on the Mac and an empty cloud
- **THEN** the cloud has 183 items and 6 outfits with the same ids, each item's photo and each outfit's photo and
  collage are in cloud storage, and the printed counts match

#### Scenario: Cloud already has data

- **WHEN** the move runs and the cloud already has items
- **THEN** it stops with a message and changes nothing

### Requirement: Local runs never use cloud data

The dev server, unit tests, e2e tests and the verify skill on the Mac SHALL use a local copy of the data and SHALL
NOT read or write the cloud database or cloud storage, even when the cloud keys exist on the Mac.

#### Scenario: Cloud keys present on the Mac

- **WHEN** the cloud keys are saved on the Mac and the e2e tests run
- **THEN** they pass using their own fake data, and the cloud data is unchanged

### Requirement: Close to no hosting cost

Hosting SHALL stay within free plans for one user's normal use: no always-running app, no paid image registry, no
paid log storage, and data within the cloud database's and storage's free limits. Claude API use SHALL NOT change.

#### Scenario: A month of normal use

- **WHEN** the user uses the app a few times a day for a month
- **THEN** the hosting bill for that month is $0 (Claude API charges aside)
