# Wear stats

The Stats page ranks the 5 most worn and 5 least worn items in the current calendar week (from Monday), month or year, counted in distinct days worn from saved outfits. Least worn is spread across categories. Each row shows rank, photo, name, subcategory, last worn date (all time) and the count; it links to the item's subcategory in the Wardrobe.

## Sub-features

- `stats-period` switches between Week, Month and Year, and the summary line says since when.
- `stats-most` lists up to 5 items worn in the period, highest count first, or an empty message.
- `stats-least` lists 5 items with the lowest counts, one category at a time, plus "…and N more items not worn".
- `stats-link` opens an item's subcategory in the Wardrobe.

## How to get to it (user POV)

- Desktop: choose `Stats` in the left menu.
- Phone: tap `Open menu`, then `Stats`.
- Direct URL: `/stats`, `/stats?period=month`, `/stats?period=year`.

## Driving it with verify.sh browser

Preconditions:

- Doctor passes. For a non-empty "Most worn", the copy needs outfits in the period: `"$V" db "SELECT worn_on, COUNT(*) FROM outfits GROUP BY worn_on"`.

- **Open.** Run `b goto /` then `b click "Stats" --contains --role link` and `b wait-text "Least worn"`. The `Week` pill is selected, and the summary reads `This week (since <Monday>) · N days with an outfit logged · M of <total> items not worn`.
- **Switch period.** Choose Month. Run `b click "Month" --role link` and `b wait-text "This month"`. The summary says `since <Mon> 1`.
- **Check most worn.** Read the counts from the copy for the same period: `"$V" db "SELECT i.tags::json->>'item_type' AS item, COUNT(DISTINCT o.worn_on) AS days FROM outfit_items oi JOIN outfits o ON o.id=oi.outfit_id JOIN items i ON i.id=oi.item_id WHERE o.worn_on >= '<period start>' GROUP BY i.id ORDER BY days DESC LIMIT 5"`. The page's `Most worn` rows match these items and counts (ties broken by most recent).
- **Least worn spread.** Under `Least worn`, the first rows come from different categories (for example Blazer, Jeans, Dress, Shoes, Bags) when several items share the lowest count.
- **Open an item.** Choose a row. Run `b click "<item name>" --contains --role link` and `b wait-gone "Most worn"`. The Wardrobe opens at that item's subcategory.
- **Proof.** Run `b shot wear-stats/month.png` and `b aria wear-stats/month.aria.yml` for each period checked.

## Gotchas

- Periods are calendar periods in the server's time zone. Early in a week, "This week" is often empty: that is correct, not a bug. Use Month or Year to see rankings.
- Counts are distinct days, not outfits: two outfits on one day count once.
- Least worn rows that were never worn say `never worn`; their order within a category is by id.
- Don't save an outfit only to make Stats non-empty unless the journey is about that. If you do, it's in the copy only.
