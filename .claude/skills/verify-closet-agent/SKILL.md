---
name: verify-closet-agent
description: Drive the Closet Agent web app (Next.js wardrobe assistant in closet-agent/web) the way a user does — in headless Chrome against an isolated copy of the user's data — and capture proof. Use to verify any change to the chat, outfit photo (OOTD) flow, Wardrobe, Stats or Calendar pages, or the menu, beyond unit tests; or when asked to "check it works in the app".
---

# Verify Closet Agent

Closet Agent is a phone-first web app: a chat (text + outfit photos → review card → collage), a Wardrobe browser, a Stats page and an outfit Calendar, behind a left menu (a drawer on phones). This skill builds the current code, serves it on its own port against a **copy** of `database/`, and drives it with **Playwright** (`@playwright/test` in `web/`) connected to a headless Google Chrome through `scripts/browser.mjs`. Playwright doesn't download its own browsers here: it attaches to the installed Chrome that `launch` starts, so page state carries over from one command to the next.

All commands below use `V="$(git rev-parse --show-toplevel)/.claude/skills/verify-closet-agent/scripts/verify.sh"` (works from anywhere in the repo). In zsh, wrap the browser in a function — `b() { "$V" browser "$@"; }` — because `B="$V browser"; $B …` does not split into words.

Before driving a feature, read [features/README.md](features/README.md) and the feature's file: they hold the exact names to click and what counts as proof.

## Launch

```bash
"$V" launch          # ~5 s: next build, next start on :3123, headless Chrome on CDP :9333
```

- Creates `closet-agent/.verify/<run-id>/` with `data/` (copy of the local database `database/pglite/` and `outfits/`; `wardrobe/` is a read-only symlink to the real photos), `evidence/`, `logs/`, `run.env`, and points `.verify/latest` at it.
- Ready means usable: it waits until `GET /api/items` returns as many items as the copied database holds and Chrome has a page. It prints `verify: ready — <n> items at http://127.0.0.1:3123` and `RUN=…`. Anything else is a failed launch (read `logs/build.log`, `logs/app.log`).
- Override ports with `APP_PORT=… CDP_PORT=… "$V" launch`.
- Seed data is the user's real wardrobe (copied). There is no empty-database mode: items only come from `pipeline/import_wardrobe.py`, which calls Claude for every photo. If `database/pglite/` is missing, launch stops and says how to make it (`node scripts/sqlite-to-pglite.mts` in `web/`, a one-time copy of `database/closet.db`).
- One run at a time: launch refuses while another run's processes are alive, because `next build` writes the shared `web/.next`. It never touches the user's own dev server (`./dev.sh` on :3000) or `database/`.
- After changing code, `cleanup` and `launch` again: the server serves the build made at launch.

## Doctor

```bash
"$V" doctor          # read-only; exit 0 = every line "ok"
```

Checks: the app process is this run's (`.verify/<run>/app.sh`, which sets `CLOSET_DATA_DIR` to the run's `data/`), the port belongs to it, `web/.next` hasn't been rebuilt since launch, `/api/items` matches the copy's item count, Chrome answers, and `ANTHROPIC_API_KEY` is set in `closet-agent/.env` (needed only for chat and outfit-photo journeys). Run it first, and again whenever anything looks off. Never drive an instance doctor doesn't accept.

## Drive

```bash
b goto /wardrobe                          # open a page (path on the app), wait for network idle
b viewport phone                          # 390x844 touch phone (sticky until "viewport desktop")
b click "Lower body" --role link          # Playwright click by role + accessible name; waits until enabled
b click "Jeans" --contains --role link    # case-insensitive substring, e.g. tiles named "jeans Jeans 5 items"
b fill "Ask about your wardrobe…" "hi"    # fill an input found by placeholder or label
b upload /abs/path/photo.jpg              # setInputFiles on the chat's hidden photo input
b press Escape                            # press a key
b click-at 5 5                            # click a viewport point (e.g. outside a modal)
b wait-text "Upper body"                  # wait for visible text (substring, any case; default 20 s; --timeout ms)
b wait-gone "Thinking…" --timeout 90000   # wait for text to disappear
b text [--out f.txt]                      # visible text
b aria f.aria.yml                         # Playwright ARIA snapshot (YAML: roles, names, levels, link URLs)
b shot f.png [--full]                     # screenshot
b eval "localStorage.getItem('closet-agent-chat-v2')"   # read-only page checks
"$V" db "SELECT COUNT(*) FROM outfits"    # read-only SQL (Postgres) on a snapshot of the run's database copy; one JSON row per line
```

- Names are Playwright accessible names: the aria-label if there is one, else the element's DOM text. They are exact and case-sensitive unless you pass `--contains`, and CSS `uppercase` doesn't count: the tab shows `LOWER BODY` but is named `Lower body`. A `title` alone doesn't name an element that has content, so icon buttons carry an `aria-label` (`New chat`, `Attach an outfit photo`).
- When a click finds nothing, the error lists every visible button, link and tab name: pick from that list, don't guess. `b aria` shows the same names in context.
- Prefer the stable handles listed in the feature files (aria-labels such as `Open menu`, `Close menu`, `Remove photo`, `Close`; button text such as `Send`, `Make collage`).
- Don't click the camera button: it opens a file chooser. `b upload` sets the file on the same input, which is what choosing a file does.

## Evidence

Everything goes under `closet-agent/.verify/<run-id>/evidence/` (relative paths given to `text --out`, `aria`, `shot` land there, folders are created as needed). Use one folder per feature, e.g. `evidence/browse-wardrobe/`. Page errors (uncaught exceptions) and console errors/warnings seen during any browser command are appended to `evidence/console.log`; an exception there fails the journey.

Proof standards:

- Drive the real user path: menu, tabs, buttons, file picker. No calling API routes with curl as a substitute, no writing localStorage or the database to set up state.
- Capture the action and the resulting state: a screenshot or `aria` dump after each meaningful step, not only the last screen.
- Verify side effects in a second, read-only view: `"$V" db …` for saved outfits and wear counts, files under the run's `data/outfits/`, `b eval` reading localStorage after a reload.
- Chat and outfit-photo journeys call the real Claude API (they cost money and need network); that is the production path, so don't mock it. Wardrobe, Stats and menu journeys make no Claude calls.

## Cleanup

```bash
"$V" cleanup         # stops only this run's processes (recorded PIDs + their children), deletes data/ and the Chrome profile
```

It keeps `evidence/` and `logs/` and lists what survived. Never kill by process name (`pkill node` would also stop the user's dev server). Run cleanup after every run, including failed ones, before launching again. Old runs pile up in `.verify/` (git-ignored); delete them when the user no longer needs the proof.

## Helpers

- `scripts/verify.sh` — `launch | doctor | browser <cmd…> | db "<sql>" | env | cleanup` (no arguments prints usage). `RUN=/path/to/.verify/<run-id>` targets a run other than `latest`.
- `scripts/browser.mjs` — the browser commands above, written with Playwright's API (`getByRole`, `getByText`, `setInputFiles`, `ariaSnapshot`, `screenshot`). Run it through `verify.sh browser`, which supplies the run's ports, `web/` (where Playwright is installed) and evidence folder. Its header comment lists every command and flag. Needs `npm install` in `web/`; doctor checks it.

Keep [features/](features/README.md) current when the app's pages, names or flows change.
