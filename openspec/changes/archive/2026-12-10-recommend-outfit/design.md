# Design

## Context

The app records what the user wore, but can't help them decide what to wear. Asking "what should I wear today?" is
declined today as off-topic. This is the first feature that uses the wardrobe to suggest something.

What exists today (under `closet-agent/web/src/`):

- `lib/llm/chat.ts` has a tool loop (`MAX_TOOL_ROUNDS`, `runTool`) but `tools()` returns `[]`. `/api/chat` returns
  `{ text, messages }`; the browser keeps `messages` as `apiMessages` (`lib/chatHistory.ts`).
- `ChatMessage.attachment` already supports `{ type: "image", url }` (used by outfit logging), but chat replies
  can't carry one yet.
- Outfit logging already shows Claude up to 16 wardrobe photos in one call (`lib/llm/outfit.ts`: `askJson`,
  `resizedPhoto(item, 480)`) and builds collages (`lib/collage.ts`: `sortForCollage`, `collageLayout`,
  `makeCollage`).
- Wear history: `wearStats(since)` in `lib/db/stats.ts`. Items: `listItems()` in `lib/db/items.ts`.
- A reverted attempt (commit `3bb4e8a`) had `lib/weather.ts` (Open-Meteo, feels-like low/high in Vancouver) and
  `lib/closetSummary.ts` (one text line per item), with tests. Both can be brought back.

## Goals / Non-Goals

**Goals**

- Ask in the chat, get one outfit for today: a collage of the items, a short reason, the item names.
- Fit today's feels-like low/high in Vancouver; leave out items worn today or the two days before.
- At most 3 Claude calls per recommendation; every Claude answer checked in code before use.
- Testable with Claude and the weather service faked.

**Non-Goals**

- Any day but today; other locations or the device's location; rain or wind.
- "Show me another" as a feature (asking again is enough); saving a recommendation as worn; a button.
- Code rules for warmth or colour matching (Claude judges from the list and the photos).

**Anti-goals** (would make it a failure even if it works)

- Suggesting an item that isn't in the wardrobe, or one worn in the last 3 days.
- Suggesting an incomplete outfit (no shoes, or a top without a bottom).
- A recommendation changing the Calendar, Stats or wear counts.
- Claude calls growing with wardrobe size, or more than 16 photos sent in one request.

## Approaches

| Approach                                                                                      | Calls | Trade-off                                                           |
| --------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------- |
| **A. Claude picks ≤ 16 candidates from a text list, then the outfit from their photos** ✅    | 3     | Sees real colours before deciding; little rule code; one extra call |
| B. Code filters candidates with warmth/colour rules, Claude picks from photos (reverted plan) | 2     | Many fragile rules to write and maintain                            |
| C. Claude picks the outfit from the text list only                                            | 2     | Cheapest, but can't see colours, so combinations may clash          |

The user picked **A**: best results for one extra call, and the least code.

## Sequence

```mermaid
sequenceDiagram
  actor U as User
  participant R as /api/chat
  participant A as lib/llm/chat.ts
  participant T as lib/recommend.ts
  participant W as Open-Meteo
  participant DB as SQLite
  participant K as Claude API

  U->>R: "what should I wear today?"
  R->>A: chat(messages)
  A->>K: call 1: chat + recommend_outfit tool
  K-->>A: tool_use recommend_outfit
  A->>T: recommendOutfit()
  T->>W: today's feels-like low/high
  alt weather fails
    T-->>A: "Couldn't get today's weather…"
  else weather ok
    T->>DB: listItems(), wearStats() (all time)
    T->>T: remove recently worn, check a complete outfit is possible
    alt not possible
      T-->>A: text naming what is missing (no more Claude calls)
    else possible
      T->>K: call 2: closet as text → ≤ 16 candidate ids
      T->>T: check the candidates hold a complete outfit
      T->>K: call 3: the candidates' photos → item ids + reason
      T->>T: check the outfit is complete
      T->>T: items-only collage, saved to database/recommendations/
      T-->>A: text + collage URL (or an error if a check failed)
    end
  end
  A-->>R: tool's text ends the turn (no 4th call)
  R-->>U: reply text + collage
```

## Decisions

- **A chat tool, not a button.** The user asks in their own words. The tool takes no input (always today, always
  Vancouver). The chat prompt allows outfit questions for today and says "today only" for other days.
- **The tool's text ends the turn.** After `recommend_outfit` runs, `chat()` stores the `tool_result` and an
  assistant message with the tool's text, and does not call Claude again. The stored conversation stays valid for
  the next turn. (Letting Claude reword it would be a 4th call with the same content.)
- **Call 2 (text only)** sees the whole closet as one line per item (~3,000 tokens for ~180 items) and the weather.
  It returns up to 16 candidate ids that can form at least one complete outfit. Recently worn items are removed before this call, so Claude never sees them.
  The user's prompt wording (kept from the earlier plan):

  > Based on today's weather (Vancouver: feels like {low} to {high} °C), select up to 16 wardrobe items from this
  > list that could be combined into a suitable outfit. Include enough alternatives for visual coordination. Make
  > sure they can form at least one complete outfit: a top and a bottom, or a dress, plus shoes. Include outerwear
  > and accessories only when appropriate for the weather. Do not select the final outfit yet.

- **Call 3 (photos)** sends each candidate's 480 px photo, as outfit logging does, and returns the chosen ids and a
  short reason.
- **Complete outfit, checked in code:** `upper_body` + `lower_body` + `shoes`, or `dress` + `shoes` (by item
  `category`; outerwear and accessories are optional extras). One pure function says what is missing from a set of
  items, used three times:
  1. Before call 2, on the items not worn recently. If they can't make an outfit, the reply names what is missing
     (e.g. "no shoes you haven't worn in the last 3 days") and no more Claude calls are made.
  2. After call 2, on the candidates.
  3. After call 3, on the chosen outfit.

  A failed check after a Claude call gives a clear message ("Couldn't put together a complete outfit, please try
  again"); there is no automatic retry, so a request never goes over 3 calls.

- **Other checks in code:** ids must be real, allowed and unique; at most 16 kept from call 2; call 3's ids must be
  a subset of the candidates. A bad answer becomes a clear error message, not a guess.
- **Weather:** bring back `lib/weather.ts` from `3bb4e8a` (Open-Meteo `apparent_temperature_min/max`,
  `America/Vancouver`, 5 s timeout). One change: a failure stops the recommendation (no Claude calls after it).
- **"Recently worn"** = in an outfit dated today or the two days before, from `wearStats()` (all time): an item is recent if its last worn day ≥ today − 2 days. The same all-time stats give the closet text its wear history (one query).
- **Collage:** items only (no outfit photo), same grid and order as today's collages. Saved as a file in
  `database/recommendations/`, served by a new API route; not stored in the database.
- **Chat reply with an image:** `/api/chat` adds an optional image URL; the chat shows it as the reply's image
  attachment, so it survives a page reload. `apiMessages` keep text only.

## Where things go

Files under `closet-agent/web/src/lib/`:

| File                       | Change                                                      |
| -------------------------- | ----------------------------------------------------------- |
| `weather.ts`               | new (from `3bb4e8a`): today's feels-like low/high           |
| `closetSummary.ts`         | new (from `3bb4e8a`): the closet as text, one line per item |
| `recommend.ts`             | new: `recommendOutfit()`, the flow above                    |
| `outfitRules.ts`           | new: what a set of items is missing to be a complete outfit |
| `llm/recommend.ts`         | new: calls 2 and 3 (schemas, checks)                        |
| `llm/prompts/recommend.ts` | new: prompts for calls 2 and 3                              |
| `llm/chat.ts`              | the `recommend_outfit` tool; end the turn after it          |
| `llm/prompts/chat.ts`      | outfit questions for today are in scope                     |
| `collage.ts`               | items-only collage                                          |
| `storage.ts`, `paths.ts`   | write and find recommendation collages                      |
| `apiClient.ts`, `types.ts` | the optional image in the chat reply                        |

Outside `lib/`: `app/api/chat/route.ts` (image in the reply), a new `app/api/recommendations/[file]/route.ts`
(serve collages), `components/chat/useChatActions.ts` (show the image).

- **SQL:** none new (`listItems`, `wearStats` exist). No schema change.
- **Prompts:** in `lib/llm/prompts/`.
- **Claude calls per action:** asking for an outfit = 3. Weather fails = 1. Not enough unworn items for a complete
  outfit = 1. Any other chat message = 1, as before.
- **Outside service:** Open-Meteo (free, no API key), once per recommendation.

## Risks / Trade-offs

- Call 2 picks a weak set from text, so call 3 has poor options → the prompt asks for alternatives and a complete
  outfit; tune with real use.
- The chat model doesn't call the tool for some wordings → the system prompt names the tool's purpose with
  examples; checked in the app.
- Collage files pile up → small JPEGs, one per request; clean-up later.
- Vancouver's date vs the server's date can differ near midnight → accepted for now.

## Left to the builder

Exact JSON schemas, function signatures, collage file names, error wording, and the test plan (step 3).
