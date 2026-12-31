# Closet Agent verification map

This directory is the maintained source for verifying what a Closet Agent user can do. Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- A run launched with `verify.sh launch` (fake data) or `verify.sh launch --real` (a copy of the real wardrobe, real Claude) and accepted by `verify.sh doctor`. The app is at `http://127.0.0.1:3123`, its data in `.verify/<run-id>/data/`.
- The recipes were written on real data. On fake data, follow the same steps and read [On fake data](#on-fake-data) for what differs.
- Browser commands go through `b() { bash "$V" browser "$@"; }` with `V="$(git rev-parse --show-toplevel)/.claude/skills/verify/scripts/verify.sh"` (works from anywhere in the repo).
- Viewport `desktop` unless the recipe says `phone`. The app is phone-first: a change to layout is verified in both.
- Chat history lives in the run's Chrome profile (localStorage key `closet-agent-chat-v2`) and starts empty on every launch.
- Never drive the user's own server on :3000 or point anything at `closet-agent/database/`.

## Driving conventions

- Start each recipe from `b goto <path>`; don't rely on where a previous recipe left the page.
- Click by the accessible names given in the recipes (Playwright's: aria-label, else DOM text; exact and case-sensitive unless `--contains`). CSS-uppercased tabs are named in normal case (`Lower body`).
- Wait for visible text (`wait-text`, `wait-gone`), never fixed sleeps. Claude-backed steps need `--timeout 90000` or more.
- Use `b upload` for photos; never click the camera button.
- Mutations (saving an outfit) happen only in the run's copy. Cleanup deletes the copy; keep the proof in `evidence/`.

## Proof and skip reporting

- Save artifacts in `evidence/<feature-id>/`: a screenshot and an ARIA snapshot (`b aria <name>.aria.yml`) of each key state, and `text --out` where wording matters.
- A mutation is proven by a second, read-only view: `"$V" db "…"` against the copy, a file under `data/outfits/`, or the Wardrobe/Stats pages showing the change.
- `evidence/console.log` must have no `exception:` lines for the journey.
- Name the feature ID and entry point (desktop menu, phone drawer, direct URL) with every artifact.
- If a precondition is missing (no API key in a `--real` run, no photo of a person, nothing worn this week), report the step as not verified with the reason. Do not report it verified through a different path.

## On fake data

| Recipe         | What differs                                                                                                                                                |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wardrobe       | 2 jeans, 1 pants; Shoes has 2 items, Dress has 2. Other counts: `closet-agent/web/e2e/fixtures.mts`                                                         |
| Stats          | Same steps. Week, Month and Year always have outfits                                                                                                        |
| Calendar       | 2 outfits today, 1 on the 1st of this month, 1 on Jan 1 and 1 on Dec 31 last year (some fall together). Use these dates in place of 2026-11-14              |
| Chat           | Every reply is `Fake Claude heard: <message>`. Skip the off-topic step: it tests Claude's judgement                                                         |
| Recommendation | Always 3 to 9 °C, a midi dress and leather boots. Skip the only-today and scope steps                                                                       |
| Outfit photo   | Upload `data/outfit.jpg`. Always a coat and jeans (found) and sneakers (not found). For the reject path, write `not-outfit` to the run's `claude-mode` file |

## Feature entry contract

Each feature file starts with an H1 and one paragraph on the user-visible behavior, then exactly these H2s in order: `Sub-features` (IDs, one line each), `How to get to it (user POV)` (every entry point), `Driving it with verify.sh browser` (starts with `Preconditions:`, then labeled steps pairing the user action, the exact command, and the observable result), `Gotchas`.

## Features

- [Browse the wardrobe](./browse-wardrobe.md): category tabs, subcategory tiles, item cards with wear counts. No Claude calls. Verified end to end with Playwright.
- [Wear stats](./wear-stats.md): most and least worn items by week, month and year. No Claude calls.
- [Menu navigation](./navigation.md): desktop sidebar and phone drawer (Chat, Wardrobe, Stats, Calendar). No Claude calls. Phone drawer steps verified with Playwright. Also covered by automated e2e tests (`npm run test:e2e`, `web/e2e/navigation.spec.ts`); use this recipe for visual review.
- [Chat](./chat.md): text messages, history kept across reloads, new chat. Calls Claude. Verified end to end with Playwright.
- [Outfit calendar](./outfit-calendar.md): month grid of logged outfits, collage modal, month navigation. No Claude calls. Verified end to end with Playwright.
- [Recommend today's outfit](./recommend-outfit.md): ask in the chat, get a complete outfit for today's Vancouver weather with a collage; nothing saved. About 5 Claude calls.
- [Log an outfit photo](./outfit-photo.md): attach a photo → review the detected pieces → collage → saved outfit. Calls Claude several times; the most valuable and the most expensive journey.
