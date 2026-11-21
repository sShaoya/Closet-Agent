# Browse the wardrobe

The Wardrobe page shows the user's clothes by category (tabs), then subcategory (tiles with a random cover photo and an item count), then the items as cards with their name, colour dots, warmth, and "Worn N× · last <date>" or "Not worn yet". Categories without subfolders (Dress, Shoes) open straight to their items.

## Sub-features

- `wardrobe-tabs` shows tabs in the order UPPER BODY, LOWER BODY, DRESS, SHOES, ACCESSORIES and highlights the current one.
- `wardrobe-tiles` shows one tile per subcategory with its item count.
- `wardrobe-items` lists a subcategory's items with colour dots, warmth and wear line; the heading shows the count.
- `wardrobe-flat` opens a category without subcategories directly at its items.
- `wardrobe-back` returns from items to the category's tiles.

## How to get to it (user POV)

- Desktop: choose `Wardrobe` in the left menu.
- Phone: tap `Open menu` (top left), then `Wardrobe`.
- From Stats: choose any ranked item, which opens its subcategory.
- Direct URL: `/wardrobe`, `/wardrobe?category=lower_body`, `/wardrobe?category=lower_body&subcategory=jeans`.

## Driving it with verify.sh browser

Preconditions:

- Doctor passes. The copy has jeans (`"$V" db "SELECT COUNT(*) FROM items WHERE category='lower_body' AND subcategory='jeans'"` > 0).

- **Open.** Choose Wardrobe in the menu. Run `b goto /` then `b click "Wardrobe" --contains --role link` and `b wait-text "Upper body"`. The five tabs are visible and the first category's tiles show.
- **Switch category.** Choose the LOWER BODY tab. Run `b click "Lower body" --role link` and `b wait-text "Jeans"`. Tiles read `Jeans` / `5 items`, `Pants` / `17 items` and so on (counts from the copy).
- **Open a subcategory.** Choose the Jeans tile. Run `b click "Jeans" --contains --role link` and `b wait-text "worn"` (every item card says `Worn …` or `Not worn yet`). The heading reads `Jeans 5`, and each card ends in `Worn N× · last <Mon D>` or `Not worn yet`.
- **Check counts.** Compare with the copy: `"$V" db "SELECT COUNT(*) FROM items WHERE category='lower_body' AND subcategory='jeans'"` equals the heading's number, and the number of `Worn` lines equals `"$V" db "SELECT COUNT(DISTINCT oi.item_id) FROM outfit_items oi JOIN items i ON i.id=oi.item_id WHERE i.subcategory='jeans'"`.
- **Flat category.** Choose SHOES. Run `b click "Shoes" --role link` and `b wait-text "Shoes"`. Item cards show at once, with no tiles and no back link.
- **Back.** Open Jeans again and choose the `‹ Lower body` link above the heading. Run `b click "Back to Lower body" --role link`. The tiles return.
- **Proof.** Run `b shot browse-wardrobe/jeans.png`, `b aria browse-wardrobe/jeans.aria.yml`, and the same on `b viewport phone`. The snapshot lists `heading "Jeans 5" [level=2]` and one `figure "<name> <colours> <warmth> <wear line>"` per item.

## Gotchas

- Tabs are uppercased by CSS: `text` and screenshots show `LOWER BODY`, but the accessible name is `Lower body`. Click `Lower body`.
- A tile's accessible name includes its photo's alt text and its count (`jeans Jeans 5 items`), so tile clicks need `--contains`.
- Cover photos are random on every visit. Don't compare tile screenshots between runs.
- Card names come from Claude's tags (`item_type`), not file names. Assert counts and wear lines, not exact names, unless you read them from the copy first.
