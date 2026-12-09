# Proposal

## Why

The app records what the user wore, but it can't help them decide what to wear. Asking "what should I wear today?"
in the chat is declined today as off-topic. This adds the first feature that uses the wardrobe to suggest something.

## What Changes

- The chat can answer "what should I wear today?" with one outfit from the user's wardrobe: a collage of the items,
  a short reason, and the list of items.
- The outfit fits today's weather in Vancouver (fixed location for now) and leaves out items worn in the last 3 days.
- The chat gets its first tool (`recommend_outfit`). One request uses 3 Claude calls: the chat, choosing up to 16
  candidate items from a text list, and picking the final outfit from their photos.
- A chat reply can now include an image (the collage).
- The recommendation is only a suggestion: it is not saved as an outfit and does not count as worn.
- `openspec/config.yaml`: location is fixed to Vancouver for now (time still comes from the server).

**Out of scope**

- Any day but today ("tomorrow", "this weekend").
- Other locations, or the device's location.
- Rain, wind or other weather beyond today's temperatures.
- "Show me another" or "something warmer" follow-ups as a separate feature (the user can still ask again).
- Saving a recommendation as worn, or logging it from the chat.
- A button for recommendations.

## Capabilities

### New Capabilities

- `outfit-recommendation`: suggest one outfit for today from the user's wardrobe, based on the weather and what was
  worn recently.

### Modified Capabilities

- `chat-assistant`: the chat may recommend today's outfit (no longer declined as off-topic), and such a request
  uses 3 Claude calls instead of 1.

## Impact

- `closet-agent/web/src/lib/`: new weather, closet summary and recommendation code; new Claude calls and prompts
  in `lib/llm/`; `lib/llm/chat.ts` gets its first tool; `lib/collage.ts` gets an items-only collage.
- `/api/chat` reply can carry an image URL; a new route serves recommendation collages.
- New folder `database/recommendations/` for collage files. No database schema change.
- New outside service: Open-Meteo (free, no API key), called once per recommendation.
- Cost: 3 Claude calls per recommendation, 2 of them with up to 16 item photos or a text list of the closet.
