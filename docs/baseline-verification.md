# Closet Agent — Stage 1 verification baseline

Executed 2026-12-04 00:17–00:40 (machine clock, MST) by Claude Code, following the approved plan (V6 skipped by
the user). Nothing in application code was changed; no failures were fixed; no tests were changed.

## What was verified

|               |                                                                                                                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commit        | `eae677bb32855c5b57287d0238e15ec1a7f4ed89` on branch `stage2-outfit-recommendation` (not pushed). App code is identical to `main` @ `64a7ad9`; the branch adds `openspec/` and reverts the Stage 2 commit.                  |
| Working tree  | Uncommitted: `closet-agent/ARCHITECTURE.md` (new), `closet-agent/web/AGENTS.md` (one doc line), 4 deleted files under `.claude/skills/create-verification-skill/` (pre-existing). No code changes.                          |
| Data          | In-app checks ran on a copy (`.verify/<run>/data/`) of `closet-agent/database/`: 183 items, 6 outfits (5 on 2026-11-14, 1 on 2026-11-17). Real `closet.db` untouched (last modified 2026-11-19; still 183/6 after the run). |
| Evidence root | `closet-agent/.verify/20261204-001751/evidence/` (**git-ignored, local only**). Static-check logs in `evidence/static/`; build/app/Chrome logs in `../logs/`.                                                               |

## Summary

| ID  | Check                  | Status                          |
| --- | ---------------------- | ------------------------------- |
| G1  | Record commit and tree | PASS                            |
| S1  | ESLint                 | PASS                            |
| S2  | Type check             | PASS                            |
| S3  | Prettier               | PASS                            |
| S4  | Ruff (pipeline)        | PASS                            |
| U1  | Vitest (web)           | PASS — 97/97                    |
| U2  | Pytest (pipeline)      | PASS — 13/13                    |
| E1  | Tagging eval (cached)  | PASS — with finding F1          |
| B1  | Production build       | PASS                            |
| V0  | Launch + doctor        | PASS                            |
| V1  | Browse the wardrobe    | PASS                            |
| V2  | Wear stats             | PASS                            |
| V3  | Outfit calendar        | PASS                            |
| V4  | Menu navigation        | PASS                            |
| V5  | Chat                   | PASS (one sub-step NOT RUN)     |
| V6  | Log an outfit photo    | NOT RUN (skipped by user: cost) |
| V7  | Cleanup                | PASS                            |

## Checks

Commands run from `closet-agent/web/` with `PATH=../.tools/node/bin:$PATH` unless noted.
`V=.claude/skills/verify-closet-agent/scripts/verify.sh`, `b() { "$V" browser "$@"; }`. Evidence paths are relative
to the evidence root.

### G1 — Record what is verified

- **Objective:** pin the exact code and tree state.
- **Command:** `git rev-parse HEAD; git branch --show-current; git status --short` (repo root).
- **Expected:** HEAD `eae677b`; only doc changes + 4 pre-existing deletions.
- **Actual:** as expected (see table above).
- **Status:** PASS · **Evidence:** `static/G1-git.log`

### S1 — Lint

- **Objective:** ESLint (Next core-web-vitals + TypeScript, `max-lines` 200 on components/app) is clean.
- **Command:** `npm run lint`
- **Expected:** exit 0, no errors.
- **Actual:** exit 0, no errors or warnings.
- **Status:** PASS · **Evidence:** `static/S1-lint.log`

### S2 — Type check

- **Objective:** strict TypeScript compiles.
- **Command:** `npm run typecheck` (`next typegen && tsc --noEmit`)
- **Expected:** exit 0.
- **Actual:** exit 0 ("Types generated successfully", no tsc errors).
- **Status:** PASS · **Evidence:** `static/S2-typecheck.log`

### S3 — Formatting

- **Objective:** Prettier style holds across `web/`.
- **Command:** `npm run format:check`
- **Expected:** exit 0 (not known in advance).
- **Actual:** exit 0, "All matched files use Prettier code style!"
- **Status:** PASS · **Evidence:** `static/S3-format.log`

### S4 — Python lint/format

- **Objective:** pipeline passes Ruff (line length 130).
- **Command:** `../.venv/bin/ruff check ../pipeline && ../.venv/bin/ruff format --check ../pipeline`
- **Expected:** both exit 0.
- **Actual:** "All checks passed!", "17 files already formatted"; both exit 0.
- **Status:** PASS · **Evidence:** `static/S4-ruff.log`

### U1 — Web unit tests

- **Objective:** all Vitest tests pass.
- **Command:** `npm test`
- **Expected:** 17 files, 97 tests passed.
- **Actual:** 17 files, 97 tests passed.
- **Status:** PASS · **Evidence:** `static/U1-vitest.log`

### U2 — Pipeline tests

- **Objective:** all pytest tests pass.
- **Command:** `npm run test:py`
- **Expected:** 13 passed.
- **Actual:** "13 passed in 0.98s".
- **Status:** PASS · **Evidence:** `static/U2-pytest.log`

### E1 — Tagging eval

- **Objective:** record tagging accuracy against `pipeline/manual_labels.json` without API calls.
- **Procedure:** confirmed beforehand that `TAG_MODEL=claude-haiku-5-5` and all 107 labelled photos are in
  `eval_runs/claude-haiku-5-5.json` (0 uncached), then `npm run eval` (no `--refresh`).
- **Expected:** report printed from cache, no API calls.
- **Actual:** exit 0; 107 photos — category 100.0%, subcategory 98.1%, main colour 88.8%, main colour in model's
  colours 88.8%, pattern 95.3%; 19 mismatches.
  Side effect: the run rewrote the tracked file `pipeline/eval_runs/claude-haiku-5-5_mismatches.csv` (21 → 19 rows; see F1).
  The diff was saved and the file restored with `git checkout --` (my side effect only).
- **Status:** PASS · **Evidence:** `static/E1-eval.log`, `static/E1-mismatches.diff`

### B1 — Production build

- **Objective:** `next build` succeeds.
- **Command:** run by `"$V" launch` (no separate `npm run build`, since both write `web/.next`).
- **Expected:** build completes; app serves.
- **Actual:** build completed; doctor confirmed the served build is current.
- **Status:** PASS · **Evidence:** `../logs/build.log`

### V0 — Launch and doctor

- **Objective:** isolated app on :3123 against a data copy, accepted by doctor.
- **Command:** `"$V" launch && "$V" doctor`
- **Expected:** "ready — 183 items"; every doctor line `ok`.
- **Actual:** "ready — 183 items at http://127.0.0.1:3123"; 8/8 `ok` (app process and data dir, port owner,
  current build, `/api/items` = 183, Chrome, Playwright 1.65.1, `ANTHROPIC_API_KEY` set). Doctor exit 0.
- **Status:** PASS · **Evidence:** this report (console output), `../logs/app.log`

### V1 — Browse the wardrobe (`browse-wardrobe.md`)

- **Objective:** tabs, tiles, items, flat category, back link; counts match the data.
- **Procedure:** desktop: menu → Wardrobe → `Lower body` → `Jeans` → `Shoes` → `Lower body` → `Jeans` →
  `Back to Lower body`; phone: `/wardrobe?category=lower_body&subcategory=jeans`. DB: jeans count, jeans worn count.
- **Expected:** heading count = DB count; "Worn" lines = DB worn items; Shoes shows items with no tiles/back link;
  back returns to tiles; no console exceptions.
- **Actual:** heading `Jeans 1` = DB 1; 0 worn lines = DB 0 (card reads "Not worn yet"); Shoes shows 24 items,
  0 "Back to" links; back shows tiles (`Pants`); phone renders; no console errors.
  Recipe example counts (Jeans 5, Pants 17) are stale — actual 1 and 13. Tile reads "1 items" (D1).
- **Status:** PASS · **Evidence:** `browse-wardrobe/` (open, lower-body, jeans, shoes, back, jeans-phone `.png`/`.aria.yml`, `lower-body.txt`)

### V2 — Wear stats (`wear-stats.md`)

- **Objective:** periods, most/least worn vs data, item link.
- **Procedure:** menu → Stats; Week, Month, Year; click top item; phone `/stats?period=year`.
  DB: top items since 2026-01-01 by distinct days, ties by most recent.
- **Expected:** Week (since Mon Nov 30) and Month (since Dec 1) empty — all outfits are in November; Year top 5
  = DB top 5; least worn spread across categories; row opens its Wardrobe subcategory.
- **Actual:** Week "since Nov 30 · 0 days · 183 of 183 not worn"; Month "since Dec 1 · 0 days"; both show the
  empty message. Year "2 days · 173 of 183 not worn"; top 5 = chelsea boots, wrap coat, cardigan, tote, beanie —
  same items and order as DB, each 1×. Least worn: Blazer, Jeans, Dress, Shoes, … (one per category). Row
  opened `/wardrobe?category=shoes&subcategory=shoes`. Phone renders. No console errors.
- **Status:** PASS · **Evidence:** `wear-stats/` (week, month, year `.png`/`.aria.yml`/`.txt`, open-item.png, year-phone.png)

### V3 — Outfit calendar (`outfit-calendar.md`)

- **Objective:** month grid, thumbnails, modal open/close, direct links, month navigation, phone fit.
- **Procedure:** menu → Calendar (default month); `Previous month` → November; open `2026-11-14, 5 outfits`;
  close by ×, Esc, tap outside; direct links for 11-14, 11-03, 11-17; Oct → Dec; phone month + modal.
- **Expected:** default = current month with "Today"; November "2 days logged" with links only on logged days;
  modal "Outfits on Nov 14" with 5 collages, URL `day=`; all closes return to `?month=2026-11`; empty day opens
  nothing; October empty; no horizontal overflow on phone.
- **Actual:** default "December 2026 · 0 days logged", "Today" label, empty-month message, no open dialog.
  November: "2 days logged"; links `2026-11-14, 5 outfits`, `2026-11-17, 1 outfit` only. Modal: 5 images,
  `?month=2026-11&day=2026-11-14`; ×/Esc/outside each closed it (× → `?month=2026-11`). Direct 11-14 opens;
  11-03 opens nothing; 11-17 shows 1 image. October empty; reached December. Phone: page 390 px = viewport,
  modal 352 px. No console errors. (Recipe precondition "5 outfits, all on 11-14" is stale.)
- **Status:** PASS · **Evidence:** `calendar/` (default, month, modal, phone, phone-modal)

### V4 — Menu navigation (`navigation.md` + Calendar)

- **Objective:** desktop sidebar and phone drawer; includes Calendar, which the recipe omits.
- **Procedure:** desktop: click Stats, Wardrobe, Calendar, Chat; check highlight. Phone: `Open menu` on /stats;
  Calendar; Wardrobe; `Close menu`; tap the dimmed area.
- **Expected:** each link reaches its path; current page highlighted; drawer lists 4 links; drawer closes on
  navigation, ×, and tap outside; top bar shows the page name.
- **Actual:** `/stats`, `/wardrobe`, `/calendar`, `/`; links Chat, Wardrobe, Stats [active], Calendar. Drawer: 4
  links + `Close menu`, Stats highlighted. Calendar and Wardrobe navigated, top bar read "Calendar" / "Wardrobe".
  × closed it. Tap outside: first screenshot (`phone-tap-outside.png`) caught the drawer mid-slide; re-test
  confirmed the tap hits the overlay and the drawer closes (`Close menu` gone, sidebar right edge −1 px,
  `phone-tap-outside-2.png`). No console errors.
- **Status:** PASS · **Evidence:** `navigation/` (desktop-stats, phone-open, phone-closed, phone-tap-outside-2, `.aria.yml`, `.txt`)

### V5 — Chat (`chat.md`) — real Claude API, 2 calls

- **Objective:** welcome, send, scope refusal, persistence, New chat.
- **Procedure:** empty chat; send "Where can I see how often I wear things?"; send "What's the capital of
  France?"; go to /stats and back; `New chat`; phone empty view. The recipe's second off-topic message (haiku)
  was **not sent**, to keep to the approved 2 calls.
- **Expected:** Send disabled when empty; reply points to Stats/Wardrobe; off-topic declined without answering;
  both messages survive navigation, `apiMessages` ≥ 2; New chat empties both lists.
- **Actual:** Send disabled = true. Reply: "Open the menu (top left) and go to Stats … Wardrobe also shows how
  often and when you last wore each item." Off-topic: "That's outside what I can help with. I can help you log
  an outfit photo or find things on the Wardrobe, Stats and Calendar pages." (no answer given). After
  navigation: both shown; localStorage messages 4, apiMessages 4. New chat: 0 and 0, old text gone. Phone renders.
  No console errors.
- **Status:** PASS (haiku off-topic sub-step: NOT RUN) · **Evidence:** `chat/` (empty, reply, off-topic, after-reload, after-reset, phone-empty)

### V6 — Log an outfit photo (`outfit-photo.md`)

- **Objective:** attach → reject non-outfit → review → picker → add → collage → saved outfit.
- **Status:** NOT RUN — skipped by the user (about 5–8 Opus calls). Last in-app evidence for this flow is from
  2026-11-20 (`.verify/20261120-234448/`), on an earlier commit.

### V7 — Cleanup

- **Objective:** stop the run without touching the user's server or data.
- **Command:** `"$V" cleanup`
- **Expected:** run stopped, evidence and logs kept, data copy removed.
- **Actual:** "stopped run 20261204-001751; evidence kept"; nothing listening on :3123 afterwards. Copy unchanged
  before cleanup (183/6).
- **Status:** PASS

## Known defects and findings

Observed in this run:

- **D1** Wardrobe tile for a one-item subcategory reads "1 items" (`browse-wardrobe/lower-body.txt`). Cosmetic.
- **F1** `pipeline/eval_runs/claude-haiku-5-5_mismatches.csv` in git is stale: re-running the eval on unchanged
  inputs gives 19 rows, the committed file has 21. Running `npm run eval` dirties the tree.
- **F2** Verify docs are stale: README "205 items" (183) and `~/Desktop/Closet-Agent` path; `browse-wardrobe.md`
  counts; `outfit-calendar.md` "5 outfits all on 11-14"; `navigation.md` omits Calendar. The script itself works
  (it resolves its own path).
- **F3** The architecture doc (then `closet-agent/ARCHITECTURE.md`, now `docs/ARCHITECTURE.md`) said nothing checks
  the colour list drift. There is a partial check: `pipeline/tests/test_vocab.py::test_vocabulary_matches_the_web_app`
  compares the pipeline list with a hard-coded copy (it does not read `web/src/lib/wardrobe.ts`, so a web-only change
  isn't caught). **Corrected in the doc after review.**

## Review outcome (2026-12-04)

Accepted by the user as the Stage 1 verification baseline, with V6 recorded as NOT RUN. Defects D1–D3 and
findings F1–F2 are deferred to later OpenSpec changes; F3 was corrected in `docs/ARCHITECTURE.md`.

From code reading (not exercised here):

- **D2** Outfit drafts never expire or get cleaned up, although the user message says the photo "has expired" (`lib/ootd.ts`, `lib/storage.ts`).
- **D3** Stale header comment in `web/src/app/calendar/page.tsx` (claims a default open day with items; `openDay` opens only a requested day, collages only — confirmed in V3).

## Untested capabilities

- Outfit photo flow end to end (V6), including the non-outfit rejection, picker and add.
- Chat error message (`chat-error`): needs a failing server or API; not driven.
- Chat refusal for a mixed request (haiku + how to log an outfit).
- Unit level: `lib/ootd.ts` analysis path, `lib/llm/chat.ts` loop, `lib/cutout.ts`, `lib/shrinkPhoto.ts`,
  `lib/paths.ts`, all API routes, React components and hooks.
- Accuracy of the outfit-photo prompts (no eval; the eval covers wardrobe tagging only).
- `pipeline/import_wardrobe.py` end to end (paid) and the Streamlit apps (`app.py`, `label_app.py`, `review_app.py`).
- Week/Month stats with real data in the period (both empty on this date).
- Fresh-machine setup (U²-Net model and `database/` are not in git).

## Environmental assumptions

- macOS (Darwin 25.6), machine time zone MST; "today" and stats periods come from the server clock.
- Node v26.13.1 from `closet-agent/.tools/node`; Python 3.15.2 from `closet-agent/.venv`; `web/node_modules`
  installed; Playwright 1.65.1 driving installed Google Chrome.
- `closet-agent/.env` has `ANTHROPIC_API_KEY` (presence checked by doctor, value not read) and
  `TAG_MODEL=claude-haiku-5-5`; `CHAT_MODEL`/`OOTD_MODEL` unset → `claude-opus-5-5`.
- Network access to the Claude API (used in V5).
- `web/.models/u2net_human_seg.onnx` present (only needed by V6).

## Remaining risks

- The most valuable journey (outfit photo: Claude analysis, matching, crop, collage, save) is not verified at
  this commit; its last proof is from 2026-11-20.
- Evidence lives in git-ignored `.verify/`; it is lost if that folder is cleaned. This report is the durable record.
- Results depend on the user's real data and the date (empty Week/Month here); a different day or dataset
  exercises different paths.
- Claude replies vary between runs; V5 asserts topic and refusal, not wording.
- The server clock (MST) differs from the configured location (Vancouver, Pacific time) in `openspec/config.yaml`;
  "today" could differ by an hour around midnight.
