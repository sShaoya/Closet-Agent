# Log an outfit photo

The user attaches a photo of their outfit (camera button), optionally adds a note, and taps Send. Claude checks it is a photo of a person wearing an outfit (a kind refusal otherwise), lists the pieces worn, and suggests the matching item from the wardrobe for each. A review card lets the user confirm, change, or remove each piece and add missing ones. `Make collage` then crops the photo to the person, builds a collage next to the confirmed items, saves the outfit for today, and shows the collage in the chat. The saved outfit counts towards wear stats.

## Sub-features

- `ootd-attach` attaches a photo with a preview, `Remove photo` (×), and a note field; nothing is sent until Send.
- `ootd-reject` answers a photo that isn't an outfit (product shot, landscape) with a kind message and no review card.
- `ootd-review` shows one row per detected piece: `I saw: <piece>`, the suggested item or `Not found in your wardrobe`, and `Confirm`, `Change` or `Pick from wardrobe`, and `Remove`.
- `ootd-picker` opens the item picker (`Which item is it? (<piece>)` or `Add an item`): category tabs, subcategory pills (`All`, …), `Closest matches` first, then `Everything else`; × (`Close`) dismisses it.
- `ootd-add` adds a missing piece with `+ Add a missing item`.
- `ootd-collage` reads `Make collage (N to confirm)` until every row is confirmed, then `Make collage`, which shows `Making your collage…`, the collage image, and `Saved your outfit for <date> with N pieces:` with the list.
- `ootd-saved` records the outfit: a new row in `outfits` with today's date, its `draft_id`, and links to the confirmed items, the photo and collage under `data/outfits/`. The draft is kept (24 hours), so the sent photo still opens.
- `ootd-open-photo` once the server replies (outfit or not), the sent photo in the chat is a link (`Your outfit photo`) to `/api/drafts/<id>/photo`; it opens the full-size photo (long side 1568 px) in a new tab for 24 hours, then a page that reads `This photo has expired.`

## How to get to it (user POV)

- Chat page: the camera button (`Attach an outfit photo`), pick a photo, then `Send`.
- Phone: the same, from the chat's bottom bar.

## Driving it with verify.sh browser

Preconditions:

- Doctor passes. The costs below are for a `--real` run; on fake data it is free (differences: [README](./README.md#on-fake-data)). One run makes 1 + (pieces) Opus calls with photos, which costs real money (roughly tens of cents).
- A real photo of a person wearing clothes from this wardrobe. The user's earlier outfit photos are in the copy: `ls "$("$V" env | sed -n "s/^DATA_DIR='\(.*\)'/\1/p")"/outfits/*.jpg | grep -v collage`. Use one of those files (from the run's `data/outfits/`, not from `database/`).
- Note the starting count: `"$V" db "SELECT COUNT(*) FROM outfits"`.

- **Attach.** Run `b goto /`, `b upload <photo>`, `b wait-text "Outfit photo attached"`. A preview with × appears; the input's placeholder is `Add a note (optional)…`. Nothing has been sent (no new chat message).
- **Send.** Run `b click "Send" --role button`, `b wait-text "Looking at your outfit…"`, `b wait-gone "Looking at your outfit…" --timeout 180000`. The photo shows in the chat, and the reply reads `I spotted N pieces and found M in your wardrobe.` above the review card. Capture `b shot outfit-photo/review.png` and `b aria outfit-photo/review.aria.yml`.
- **Open the sent photo.** `b aria outfit-photo/review.aria.yml` shows `link "Your outfit photo"` with `/url: /api/drafts/<id>/photo`. The browser helper drives only the first tab, so open it with a short Playwright script on the same Chrome (`chromium.connectOverCDP("http://127.0.0.1:9333")`, take the app's page, then `Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Your outfit photo" }).nth(n).click()])`). The new tab's URL is the link, it shows an image with `naturalWidth`/`naturalHeight` up to 1568 (not the small chat copy), and the chat tab stays on `/`. Screenshot the new tab.
- **Change one piece.** On a row, choose `Change`. Run `b click "Change" --role button` and `b wait-text "Which item is it?"`. The picker opens on that piece's category with `Closest matches` at the top. Choose a tile: `b click "<item name>" --contains --role button`. The picker closes and the row shows `Confirmed`.
- **Remove and add.** Choose `Remove` on another row (`b click "Remove" --role button --nth 2`); the row disappears. Choose `+ Add a missing item`, pick a tile, and a row `Added by you` appears, already confirmed.
- **Confirm the rest.** For each remaining row, run `b click "Confirm" --role button` until `b text` shows `Make collage` without `to confirm`.
- **Make collage.** Run `b click "Make collage" --role button`, `b wait-text "Making your collage…"`, `b wait-text "Saved your outfit for" --timeout 120000`. The collage image appears above the saved message; the review card's buttons are gone. Capture `b shot outfit-photo/collage.png --full`.
- **Side effects.** `"$V" db "SELECT COUNT(*) FROM outfits"` is the starting count + 1. `"$V" db "SELECT o.worn_on, i.tags::json->>'item_type' FROM outfits o JOIN outfit_items oi ON oi.outfit_id=o.id JOIN items i ON i.id=oi.item_id WHERE o.id=(SELECT MAX(id) FROM outfits)"` lists exactly the confirmed items, dated today. The newest `data/outfits/*-collage.jpg` exists, `SELECT draft_id FROM outfits WHERE id=(SELECT MAX(id) FROM outfits)` is the draft's id, and `data/outfits/drafts/<id>.jpg` is still there. Open the sent photo again (as above), and again after `b goto /` (reload): it still opens.
- **Second view.** Run `b goto "/stats?period=week"`. The confirmed items appear under `Most worn` with `1×`. In the Wardrobe their cards read `Worn N× · last <today>`.
- **Reject path.** Attach a non-outfit image (for example a wardrobe item photo, which is a product shot: any file under the run's `data/wardrobe/`) and Send. The reply is a short, kind message with no review card, and the `outfits` count does not change. The sent photo is still a link with its own draft id and opens full size. To see the expired page without waiting, set that draft's `createdAt` back 25 hours (as in **Expired photo**) and open the link: the new tab reads `This photo has expired. Photos you send can be opened for 24 hours.`
- **Expired photo.** Attach and Send a photo as above and wait for the review card. Make the new draft 25 hours old: its age is the `createdAt` (ms) saved in `<run>/data/outfits/drafts/<id>.json` (the copy starts with no drafts, so only this one is there); set it back 25 hours, e.g. (needs `jq`) `f=$(ls <run>/data/outfits/drafts/*.json); jq '.createdAt -= 90000000' "$f" > "$f.tmp" && mv "$f.tmp" "$f"`. Confirm or remove every row and tap `Make collage`. The chat shows `⚠️ This outfit photo has expired. Please send it again.`, the review card stays open, and `"$V" db "SELECT COUNT(*) FROM outfits"` is unchanged. Capture `b shot outfit-photo/expired.png`. Driven on 2026-12-09.

## Gotchas

- Driven end to end on 2026-11-20 (phone viewport): analysis took under a minute, the collage about 15 s. Opening sent photos (outfit, not an outfit, after saving, after reload, expired) driven on 2026-12-16 (desktop). Adding an item that is already on the card saves it once.
- Claude's piece names and suggestions vary between runs. Assert structure (rows, buttons, counts, saved items), not wording.
- `Confirm`, `Change`, and `Remove` repeat on every row: use `--nth` and re-read `b text` after each change, because rows reorder only when removed or added.
- The picker's item tiles are buttons whose name contains the item's name (photo alt + caption): click them with `--contains`. The tabs inside the picker are buttons too (not links), named in normal case (`Lower body`).
- `Make collage` matches only the enabled button exactly; while rows are left it is named `Make collage (N to confirm)` and is disabled.
- After `Make collage` succeeds, the review card can't be re-submitted from the UI. Sending the same save request again returns the same outfit (no second row); other items or another date are refused. If collage-making fails, the card returns to editable and a red `⚠️` message explains why.
- Cropping to the person uses the local model `web/.models/u2netp.onnx` (copy it from the rembg release; see `web/Dockerfile`). If that file is missing, the collage uses the uncropped photo and the server logs `cutout: model missing`; that is a degraded pass, report it.
- The date saved is the browser's local date (`localDate()`), sent with the request.
