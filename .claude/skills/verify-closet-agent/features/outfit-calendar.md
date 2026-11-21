# Outfit calendar

The Calendar page shows a month as a Monday-first grid. A day with a logged outfit shows that outfit's photo (with `+N` when more than one outfit was logged); a day without one is only its date number, and today's number is bold with `Today` under it (a day with an outfit today keeps a dark ring around the photo). Tapping a day with an outfit opens a modal with that day's collage(s), nothing else; ×, Esc, or a tap outside closes it. ‹ and › change the month.

## Sub-features

- `calendar-month` shows the month title, the number of days logged, weekday headers Mon–Sun, and the days.
- `calendar-thumbs` shows the first outfit's photo on each logged day, and `+N` for extra outfits; empty days are plain numbers, not links.
- `calendar-modal` opens a day's collages in a modal (`Outfit k of n` when there are several); the URL gets `day=YYYY-MM-DD`.
- `calendar-close` closes the modal with ×, Esc, or a tap outside the panel, back to the month's URL.
- `calendar-nav` moves to the previous or next month; a month with nothing logged says so.

## How to get to it (user POV)

- Desktop: choose `Calendar` in the left menu.
- Phone: tap `Open menu`, then `Calendar`.
- Direct URL: `/calendar`, `/calendar?month=2026-11`, `/calendar?month=2026-11&day=2026-11-14` (opens the modal).

## Driving it with verify.sh browser

Preconditions:

- Doctor passes. Know which days have outfits: `"$V" db "SELECT worn_on, COUNT(*) AS outfits FROM outfits GROUP BY worn_on"`. At the time of writing the copy has 5 outfits, all on 2026-11-14.

- **Open.** Choose Calendar in the menu. Run `b goto /` then `b click "Calendar" --contains --role link` and `b wait-text "logged"`. The title is the current month (`November 2026`) and `· N days logged` (`1 day logged` for one). No modal is open: `b eval "!!document.querySelector('dialog[open]')"` prints `false`.
- **Thumbnails vs empty days.** Run `b aria calendar/month.aria.yml`. Each logged day is a link named `<YYYY-MM-DD>, N outfit(s)` (`link "2026-11-14, 5 outfits"`); the empty days appear only as text, with no links. `b shot calendar/month.png` shows the photo and `+4` on the 14th and bare numbers elsewhere.
- **Open a day.** Run `b click "2026-11-14, 5 outfits" --role link` and `b wait-text "Outfit 1 of 5"`. A modal named `Outfits on Nov 14` shows 5 collages and nothing else (no item list): `b eval "document.querySelectorAll('dialog[open] img').length"` equals the outfit count from the copy. The URL has `day=2026-11-14`. Capture `b shot calendar/modal.png` and `b aria calendar/modal.aria.yml`.
- **Close with ×.** Run `b click "Close" --role button` and `b wait-gone "Outfit 1 of 5"`. `b eval "location.search"` is `?month=2026-11`.
- **Close with Esc.** Open the day again, then run `b press Escape` and `b wait-gone "Outfit 1 of 5"`.
- **Close by tapping outside.** Open the day again, then run `b click-at 5 5` (the dimmed area outside the panel) and `b wait-gone "Outfit 1 of 5"`.
- **Direct link.** Run `b goto "/calendar?month=2026-11&day=2026-11-14"` and `b wait-text "Outfit 1 of 5"`: the modal opens. `b goto "/calendar?month=2026-11&day=2026-11-03"` (no outfit) opens nothing.
- **Change month.** Run `b goto "/calendar?month=2026-11"`, `b click "Previous month" --role link`, `b wait-text "October 2026"`. The page reads `0 days logged` and `No outfits logged this month.` Then `b click "Next month" --role link` twice to reach `December 2026`.
- **Phone.** Run `b viewport phone`, `b goto "/calendar?month=2026-11"`, `b shot calendar/phone.png`; then open the 14th and `b shot calendar/phone-modal.png`. All 7 columns fit, and the modal fits the screen width.
- **Proof.** The screenshots and ARIA snapshots above.

## Gotchas

- "Today" and the default month come from the server's clock: the same journey shows a different month on another date. Use `?month=` for repeatable checks.
- Days outside the month are blank. Empty days are not links, so `click "2026-11-03 …"` failing is correct.
- The modal is a native `<dialog>` opened from the URL. Closing it replaces the URL with the month's, so the browser's back button doesn't reopen it.
- A day's cell shows only the first outfit's photo; the others are counted in `+N`.
- An outfit without a collage shows its photo in the modal. Outfits saved by the app always have a collage.
- `click-at` coordinates are in the current viewport. (5, 5) is outside the panel on both phone and desktop.
