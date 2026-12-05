# Menu navigation

A left menu switches between Chat, Wardrobe, Stats and Calendar. On a computer it is always visible on the left with the current page highlighted; on a phone a top bar shows a menu button and the current page name, and that button slides the menu in over a dimmed page.

## Sub-features

- `nav-desktop` shows the sidebar with `Chat`, `Wardrobe`, `Stats`, `Calendar` (each with an icon) and highlights the current page.
- `nav-phone-open` opens the drawer from the menu button (aria-label `Open menu`).
- `nav-phone-close` closes it with × (`Close menu`), by tapping the dimmed page, or by choosing a link.
- `nav-title` shows the current page's icon and name in the phone top bar.

## How to get to it (user POV)

- Desktop: the sidebar on every page.
- Phone: the menu button at the top left of every page.

## Driving it with verify.sh browser

Preconditions:

- Doctor passes.

- **Desktop links.** Run `b viewport desktop`, `b goto /`, `b click "Stats" --contains --role link`, `b wait-text "Least worn"`, then `b eval "location.pathname"`. It prints `"/stats"`, and the Stats link is the dark highlighted one in `b shot navigation/desktop-stats.png`. Repeat for `Wardrobe` (`b wait-text "Upper body"`, `"/wardrobe"`), `Calendar` (`b wait-text "logged"`, `"/calendar"`) and `Chat` (`"/"`).
- **Phone drawer.** Run `b viewport phone`, `b goto /stats`, `b click "Open menu"`. The drawer shows `Closet Agent`, the four links and ×, with Stats highlighted (`b shot navigation/phone-open.png`).
- **Navigate from the drawer.** Run `b click "Calendar" --contains --role link` and `b wait-text "logged"`. The drawer is closed and the top bar reads `Calendar`. Open the menu again, then `b click "Wardrobe" --contains --role link` and `b wait-text "Upper body"`; the top bar reads `Wardrobe`.
- **Close with ×.** Run `b click "Open menu"` then `b click "Close menu"`. The drawer slides away and the page is unchanged (`b shot navigation/phone-closed.png`).
- **Close by tapping outside.** Run `b click "Open menu"` then `b click-at 340 400` (the dimmed page, right of the 224 px drawer). The drawer slides away and the page is unchanged: `b eval "document.querySelector('aside').getBoundingClientRect().right"` prints `0` or less (`b shot navigation/phone-tap-outside.png`).
- **Proof.** The screenshots above plus `b aria navigation/phone-open.aria.yml` while the drawer is open.

## Gotchas

- On desktop the drawer controls (menu button, ×) exist but are hidden; `click "Open menu"` fails there by design.
- `viewport` is remembered between commands. Set it explicitly at the start of each recipe.
- The drawer slides for about 150 ms. A screenshot or `eval` taken right after a close can catch it half-open; take it again before calling it a failure.
