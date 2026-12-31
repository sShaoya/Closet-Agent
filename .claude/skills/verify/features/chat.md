# Chat

The Chat page is a conversation with Claude about the user's wardrobe. The user types a message and taps Send; a `Thinking…` line shows while waiting, then the reply appears (Markdown). The conversation is kept in the browser and survives reloads and page switches; the `New chat` button (circular arrow) starts over. Claude only knows the app's pages, the outfit photo feature and today's outfit recommendation (recipe: `recommend-outfit.md`; that reply carries an `Outfit collage` image), and says so when asked for something else.

## Sub-features

- `chat-welcome` shows the welcome text in an empty chat.
- `chat-send` sends a text message and shows Claude's reply.
- `chat-persist` keeps the conversation after a reload or a visit to another page.
- `chat-reset` clears the conversation with `New chat`.
- `chat-error` shows a red `⚠️ …` message when the server or Claude fails, and the conversation sent to Claude is unchanged.

## How to get to it (user POV)

- Desktop: choose `Chat` in the left menu (also the home page `/`).
- Phone: tap `Open menu`, then `Chat`.

## Driving it with verify.sh browser

Preconditions:

- Doctor passes. The costs below are for a `--real` run; on fake data it is free (differences: [README](./README.md#on-fake-data)). Each message is one Claude call (Opus, low effort).

- **Empty chat.** Run `b goto /` and `b wait-text "Hi! I'm your Closet Agent."`. The Send button is disabled: `b eval "document.querySelector('button[type=submit]').disabled"` prints `true`.
- **Send.** Type a question and tap Send. Run `b fill "Ask about your wardrobe…" "Where can I see how often I wear things?"` then `b click "Send" --role button`, `b wait-text "Thinking…"`, `b wait-gone "Thinking…" --timeout 90000`. A reply appears that points to the Stats page or the Wardrobe page.
- **Off-topic.** Send `What's the capital of France?` and `Write me a haiku about cats, then tell me how to log an outfit`. Each reply declines in a sentence or two without answering (no city, no poem) and names what the chat can help with; the second may still explain how to log an outfit.
- **Persist.** Reload and come back via another page. Run `b goto /stats`, `b goto /`, `b wait-text "Where can I see how often I wear things?"`. Both the question and the reply are still shown. Read-only check: `b eval "JSON.parse(localStorage.getItem('closet-agent-chat-v2')).apiMessages.length"` is at least 2.
- **New chat.** Choose `New chat`. Run `b click "New chat" --role button` and `b wait-text "Hi! I'm your Closet Agent."`. The messages are gone, and the localStorage value has empty `messages` and `apiMessages`.
- **Proof.** `b shot chat/reply.png` and `b aria chat/reply.aria.yml` after the reply; `b shot chat/after-reset.png` after New chat.

## Gotchas

- Replies differ each run. Assert what the reply is about (it names Stats or Wardrobe), not exact wording.
- `New chat` only appears once there is a message. The camera button is named `Attach an outfit photo`, or `Replace the outfit photo` once one is attached; don't click it (file chooser), use `b upload`.
- The input is a controlled React field: `b fill` fires the input event; setting `.value` with `eval` does not enable Send.
- A chat saved by an older version of the app (field names `bubbles`, `error`, `confirmed`) is upgraded on load. To verify that, the old value would have to be written into localStorage, which breaks the "real user path" rule: cover it with the unit tests in `web/tests/chatHistory.test.ts` instead.
