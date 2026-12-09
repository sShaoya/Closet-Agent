# Design

## Context

- The chat agent (`lib/llm/chat.ts`) already has a tool loop (`MAX_TOOL_ROUNDS`, `runTool`), but `tools()` returns
  `[]`. `/api/chat` returns `{ text, messages }`; the browser keeps `messages` as `apiMessages`
  (`lib/chatHistory.ts`). Chat replies can't carry an image yet, but `ChatMessage.attachment` already supports
  `{ type: "image", url }` (used by outfit logging).
- Outfit logging already shows Claude up to 16 wardrobe photos in one call (`matchItem`, `resizedPhoto(item, 480)`),
  asks for structured JSON (`askJson`), and builds collages (`lib/collage.ts`, photo + items).
- Wear history comes from `wearStats(since)` (`lib/db/stats.ts`).
- A reverted earlier attempt (commit `3bb4e8a`) had `lib/weather.ts` (Open-Meteo, feels-like low/high) and
  `lib/closetSummary.ts` (one text line per item). Both can be brought back.

## Goals / Non-Goals

**Goals:** one outfit for today in 3 Claude calls; every Claude answer checked before use; testable with Claude and
the weather service faked.

**Non-Goals:** a planning step with code-side matching rules (warmth ranges, colour slots): Claude chooses
candidates from the text list instead (see Decisions).

## Sequence

```mermaid
sequenceDiagram
  actor U as User
  participant C as Chat (useChatActions)
  participant R as /api/chat
  participant A as lib/llm/chat.ts
  participant T as lib/recommend.ts
  participant W as Open-Meteo
  participant DB as SQLite
  participant L as lib/llm/recommend.ts
  participant K as Claude API

  U->>C: "what should I wear today?"
  C->>R: POST {messages}
  R->>A: chat(messages)
  A->>K: call 1: chat + recommend_outfit tool
  K-->>A: tool_use recommend_outfit
  A->>T: recommendOutfit()
  T->>W: today's feels-like low/high (Vancouver)
  alt weather fails
    T-->>A: text "Couldn't get today's weather…"
  else weather ok
    T->>DB: listItems(), wearStats(today − 2 days)
    T->>T: drop items worn in the last 3 days, build closet summary (text)
    T->>L: chooseCandidates(weather, summary)
    L->>K: call 2: text only, up to 16 ids or "can't make an outfit"
    K-->>L: {can_form_outfit, candidate_ids, missing}
    L-->>T: checked ids (real, allowed, ≤ 16)
    alt can't form an outfit
      T-->>A: text naming what is missing
    else candidates
      T->>L: pickOutfit(weather, candidates)
      L->>K: call 3: ≤ 16 item photos
      K-->>L: {item_ids, reason}
      L-->>T: checked ids (subset of candidates)
      T->>T: makeItemsCollage(items), save to database/recommendations/
      T-->>A: {text, collageUrl}
    end
  end
  A->>A: end the turn with the tool's text (no 4th call)
  A-->>R: {text, messages, image?}
  R-->>C: reply
  C->>C: show text + collage, store messages as apiMessages
```

## Decisions

**A chat tool, not a button.** The user asks in their own words. Call 1 is the normal chat call, so it costs
nothing extra to decide; the tool takes no input (always today, always Vancouver).

**End the turn with the tool's text (3 calls, not 4).** After `recommend_outfit` runs, `chat()` does not call
Claude again. It appends the `tool_result` and then an assistant message with the tool's text, so the stored
conversation stays valid for the next turn (user → assistant tool_use → user tool_result → assistant text).
Alternative: the normal loop, where Claude rewrites the tool's answer (4 calls, same content).

**Claude chooses up to 16 candidates from text (call 2), then picks from photos (call 3).** Call 2 sees the whole
closet cheaply as text (about 3,000 tokens for ~180 items) and today's weather. Call 3 sees only the candidates'
photos, where colours and styles are visible. Alternative (the reverted plan): Claude writes an abstract plan and
code finds items with warmth/colour rules. More code and rules to maintain, for no clear gain.

**Call 2 prompt** (user's wording, with the weather, the list and the complete-outfit rule added):

> Based on today's weather (Vancouver: feels like {low} to {high} °C), select up to 16 wardrobe items from this
> list that could be combined into a suitable outfit. Include enough alternatives for visual coordination. Make sure
> they can form at least one complete outfit: a top and a bottom, or a dress, plus shoes. Include outerwear and
> accessories only when appropriate for the weather. Do not select the final outfit yet.

Schema: `{ can_form_outfit: boolean, candidate_ids: string[] (enum of the listed ids), missing: string }`.
`validate.ts` has no `maxItems`, so code keeps the first 16 unique ids.

**Call 3** sends each candidate as `Candidate <id>: <item_type>` + its 480 px photo (same as `matchItem`).
Schema: `{ item_ids: string[] (enum of the candidate ids), reason: string }`. Code rejects an empty pick.

**Recently worn = worn since today − 2 days**, using `wearStats(since)`. These items are removed before call 2, so
Claude never sees them. "Can't make an outfit" is Claude's judgement in call 2 (`can_form_outfit: false` +
`missing`), not a code rule.

**Weather:** bring back `lib/weather.ts` from `3bb4e8a` (Open-Meteo `apparent_temperature_min/max`,
`America/Vancouver`, 5 s timeout). Change one thing: a failure stops the recommendation instead of going on
without weather (spec).

**Items-only collage:** add `makeItemsCollage(items)` to `lib/collage.ts`, using the same grid and
`sortForCollage` order, with no photo column. Saved as `database/recommendations/<date>-<id>.jpg`, served by a new
`GET /api/recommendations/[file]` route (file name checked with a regex, like draft ids). Not stored in the
database.

**Chat reply with an image:** `/api/chat` returns `{ text, messages, image?: string }`; `sendMessage` passes it on;
`useChatActions.sendText` adds it as the reply's `{ type: "image", url }` attachment. `apiMessages` keep only text.

**Files that change** (under `web/src/`):

| File                                                                    | Change                                                                                          |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `lib/weather.ts`                                                        | new (from `3bb4e8a`): `todayWeather()`, `parseWeather()`                                        |
| `lib/closetSummary.ts`                                                  | new (from `3bb4e8a`): one text line per item                                                    |
| `lib/recommend.ts`                                                      | new: `recommendOutfit()`, the flow above                                                        |
| `lib/llm/recommend.ts`, `lib/llm/prompts/recommend.ts`                  | new: calls 2 and 3, schemas, prompts                                                            |
| `lib/llm/chat.ts`, `lib/llm/prompts/chat.ts`                            | the `recommend_outfit` tool; end the turn after it; prompt allows outfit questions (today only) |
| `lib/collage.ts`                                                        | `makeItemsCollage()`                                                                            |
| `lib/storage.ts`, `lib/paths.ts`                                        | write and find recommendation collages                                                          |
| `app/api/chat/route.ts`, `app/api/recommendations/[file]/route.ts`      | `image` in the reply; serve collages                                                            |
| `lib/apiClient.ts`, `components/chat/useChatActions.ts`, `lib/types.ts` | pass the image to the chat                                                                      |

SQL: none new (`listItems`, `wearStats` already exist). Prompts: in `lib/llm/prompts/`.

**Claude calls per action:** asking for an outfit = 3 (call 1 chat, call 2 text, call 3 ≤ 16 photos). Weather
failure = 1. Can't make an outfit = 2. Any other chat message = 1, as before.

## Risks / Trade-offs

- [Claude picks a weak set in call 2 (from text only), so call 3 has poor options] → call 2 asks for alternatives
  and a complete outfit; tune the prompt with real use; the in-app check looks at real results.
- [Claude returns ids that aren't candidates, or an empty pick] → schemas use an enum of allowed ids, and code
  checks again; an empty pick becomes an error message.
- [The chat model doesn't call the tool for some phrasings] → the system prompt names the tool's purpose with
  examples; checked in the in-app recipe.
- [Collage files pile up in `database/recommendations/`] → small JPEGs, one per request; clean-up left for later.
- [Open-Meteo is down or slow] → 5 s timeout, clear message, no Claude calls wasted.
- [Vancouver date vs server date differ around midnight (server clock is MST)] → accepted for now.
