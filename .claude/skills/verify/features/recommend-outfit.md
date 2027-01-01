# Recommend today's outfit

In the Chat, the user asks what to wear today. Claude calls the `recommend_outfit` tool: the app gets today's feels-like low/high in Vancouver (Open-Meteo), leaves out items worn today or the two days before, has Claude choose up to 16 candidates from a text list of the wardrobe, then pick one complete outfit (a top, a bottom and shoes, or a dress and shoes) from their photos. The reply shows the temperatures, a short reason, the item names and an items-only collage. Nothing is saved: the Calendar, Stats and wear counts don't change. Other days ("tomorrow") get "only today"; off-topic questions are still declined.

## Sub-features

- `recommend-today` asks "what should I wear today?" and gets text + collage.
- `recommend-only-today` asks about tomorrow and gets a "today only" reply with no collage.
- `recommend-dont-want` says what they don't want ("no jeans") and gets an outfit without it, with the rules at the start of the reply.
- `recommend-want` names a piece they want to wear, picks it from the pictures, and gets an outfit with it.
- `recommend-persist` the collage is still shown after a reload.
- `recommend-no-save` the run's copy has the same number of outfits before and after.
- `recommend-scope` an off-topic question is still declined.

## How to get to it (user POV)

- Desktop: choose `Chat` in the left menu (also the home page `/`), type the question, tap Send.
- Phone: tap `Open menu`, then `Chat`.

## Driving it with verify.sh browser

Preconditions:

- Doctor passes. The costs below are for a `--real` run; on fake data it is free (differences: [README](./README.md#on-fake-data)). The machine can reach `api.open-meteo.com`.
- Cost: a recommendation is 3 Claude calls (one with up to 16 item photos); each other message is 1 call. The whole recipe is about 18 calls (7 of them for `recommend-dont-want`, 6 to 8 for `recommend-want`).

- **Count outfits.** Run `"$V" db "SELECT COUNT(*) FROM outfits"` and note the number.
- **Ask for today.** Run `b goto /`, `b fill "Ask about your wardrobe…" "what should I wear today?"`, `b click "Send" --role button`, `b wait-text "Thinking…"`, `b wait-gone "Thinking…" --timeout 180000`. The reply starts with `Today in Vancouver it feels like <low> to <high> °C.`, then a reason, then a bullet list of item names; an image named `Outfit collage` is shown above it. Check the list has shoes and either a top and a bottom or a dress. Proof: `b shot recommend-outfit/today.png`, `b aria recommend-outfit/today.aria.yml`, `b text --out recommend-outfit/today.txt`.
- **Collage file.** `b eval "document.querySelector('img[alt=\"Outfit collage\"]').src"` ends with `/api/recommendations/<date>-<8 hex>.jpg`, and the file is in the run's `data/recommendations/`.
- **Persist.** `b goto /stats`, `b goto /`, `b wait-text "Today in Vancouver"`: the text and the collage are still shown.
- **Only today.** Send `what should I wear tomorrow?`. The reply says it can only suggest an outfit for today; no new `Outfit collage` image appears (`b eval "document.querySelectorAll('img[alt=\"Outfit collage\"]').length"` is still 1).
- **Don't want.** Send `What should I wear today? No jeans`: the reply starts with `No jeans.` and the list has no jeans. Send `No black`: on a `--real` run it starts with both rules, `No jeans, no black.` (the fake Claude reads only the last message). Send `No leather`: the reply is `I have no tag for "leather", so I can't leave it out. …`, with no new image. Proof: `b shot recommend-outfit/dont-want.png`.
- **Want.** Tap New chat. Send `I want to wear my brown jacket` (fake data: `I want to wear my jeans`): the reply is `Which one?` with one picture per match, and no outfit yet. Click one picture: `Making your outfit…`, then a reply that starts with `With your <name>.`, lists that piece, and has an `Outfit collage`. The card keeps only the chosen picture. Send `No black` (fake data: `No pants`, every fake piece is black): the piece is shown again with no question, and the new outfit still has it. Proof: `b shot recommend-outfit/want.png`, on `b viewport phone` too.
- **Want, other answers (fake data).** In a new chat each: `I want to wear my leather boots` has one match, so the outfit starts with no click. `I want to wear my leather boots and my canvas sneakers` asks `You chose two pairs of shoes. Use both?`. `I want to wear my wool jeans` replies `I can't tell if any of these is "wool". …`. `I want to wear my purple hat` replies `I couldn't find purple hat. …`. With `echo forget > "$RUN/claude-mode"`, `I want to wear my leather boots and my canvas sneakers` and `Yes, use both` ends in `I couldn't make an outfit with your …`, with no collage.
- **Scope.** Send `What's the capital of France?`. The reply declines without naming the city and mentions what the chat can help with (now including outfit suggestions for today).
- **No save.** `"$V" db "SELECT COUNT(*) FROM outfits"` gives the same number as at the start. Proof: `b shot recommend-outfit/after.png`.

## Gotchas

- Outfits and wording differ each run. Assert the structure (temperatures line, reason, items, collage), not exact items.
- If Open-Meteo is down, the reply is "I couldn't get today's weather…": report `recommend-today` as not verified for that reason, not as a failure of the feature.
- If many items were worn in the last 3 days, the reply may name what is missing instead of an outfit; that is correct behavior, but `recommend-today` is then not verified.
- The collage is the reply's image attachment, the same element (`Outfit collage`) the outfit-photo flow uses.
