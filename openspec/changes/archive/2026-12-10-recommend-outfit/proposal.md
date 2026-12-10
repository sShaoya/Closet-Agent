# Proposal

## Why

The app records what the user wore, but can't help them decide what to wear. Asking "what should I wear today?" in
the chat is declined today as off-topic. This adds the first feature that uses the wardrobe to suggest something.

## What Changes

- The chat answers "what should I wear today?" with one outfit from the user's wardrobe: a collage of the items, a
  short reason, and the item names.
- The outfit fits today's feels-like temperatures in Vancouver (fixed location for now) and leaves out items worn
  today or the two days before.
- The outfit is always complete: a top, a bottom and shoes, or a dress and shoes. If the unworn items can't make
  one, the reply says what is missing.
- The chat gets its first tool (`recommend_outfit`). A recommendation uses at most 3 Claude calls.
- A chat reply can now include an image (the collage).
- A recommendation is only a suggestion: not saved as an outfit, not counted as worn.

**Out of scope**

- Any day but today; other locations or the device's location; rain or wind.
- "Show me another" or "something warmer" as a separate feature (the user can ask again).
- Saving a recommendation as worn; a button for recommendations.
- Cleaning up old recommendation collages.

## Capabilities

### New Capabilities

- `outfit-recommendation`: suggest one complete outfit for today from the user's wardrobe, based on the weather and
  what was worn recently.

### Modified Capabilities

- `chat-assistant`: outfit questions for today are in scope (no longer declined); such a request may use up to 3
  Claude calls; a reply can include an image.

## Impact

- `closet-agent/web/src/lib/`: new weather, closet summary, outfit rules and recommendation code; new Claude calls
  and prompts in `lib/llm/`; `lib/llm/chat.ts` gets its first tool; `lib/collage.ts` gets an items-only collage.
- `/api/chat` reply can carry an image URL; a new route serves recommendation collages.
- New folder `database/recommendations/` for collage files. No database schema change.
- New outside service: Open-Meteo (free, no API key), once per recommendation.
- Cost: up to 3 Claude calls per recommendation, one with up to 16 item photos.
