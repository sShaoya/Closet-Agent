# Menu navigation

A left menu switches between Chat, Wardrobe and Stats. On a computer it is always visible on the left with the current page highlighted; on a phone a top bar shows ☰ and the current page name, and ☰ slides the menu in over a dimmed page.

## Sub-features

- `nav-desktop` shows the sidebar with `💬 Chat`, `👗 Wardrobe`, `📊 Stats` and highlights the current page.
- `nav-phone-open` opens the drawer from ☰ (aria-label `Open menu`).
- `nav-phone-close` closes it with × (`Close menu`), by tapping the dimmed page, or by choosing a link.
- `nav-title` shows the current page's icon and name in the phone top bar.

## How to get to it (user POV)

- Desktop: the sidebar on every page.
- Phone: the ☰ button at the top left of every page.

## Driving it with verify.sh browser

Preconditions:

- Doctor passes.

- **Desktop links.** Run `b viewport desktop`, `b goto /`, `b click "Stats" --contains --role link`, `b wait-text "Least worn"`, then `b eval "location.pathname"`. It prints `"/stats"`, and the Stats link is the dark highlighted one in `b shot navigation/desktop-stats.png`.
- **Phone drawer.** Run `b viewport phone`, `b goto /stats`, `b click "Open menu"`. The drawer shows `Closet Agent`, the three links and ×, with Stats highlighted (`b shot navigation/phone-open.png`).
- **Navigate from the drawer.** Run `b click "Wardrobe" --contains --role link` and `b wait-text "Upper body"`. The drawer is closed and the top bar reads `👗 Wardrobe`.
- **Close without navigating.** Run `b click "Open menu"` then `b click "Close menu"`. The drawer slides away and the page is unchanged (`b shot navigation/phone-closed.png`).
- **Proof.** The screenshots above plus `b aria navigation/phone-open.aria.yml` while the drawer is open.

## Gotchas

- Link names include the emoji (`👗 Wardrobe`): use `--contains` or the full name.
- On desktop the drawer controls (☰, ×) exist but are hidden; `click "Open menu"` fails there by design.
- `viewport` is remembered between commands. Set it explicitly at the start of each recipe.
