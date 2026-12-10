# Tasks

All commands run from `closet-agent/web/` after `export PATH=$PWD/../.tools/node/bin:$PATH`. Before ticking a task:
`npm run lint && npm run typecheck && npm test`. Unit tests use `tests/helpers/tempData.ts` (never `database/`) and
fake Claude (`vi.mock("@/lib/llm/client")`, as `tests/ootd.test.ts` does) and the weather (`fetchFn` argument).

## Test plan

Specs: `specs/outfit-recommendation` (OR) and `specs/chat-assistant` (CA). No chat or recommendation tests exist
today; `tests/collage.test.ts`, `tests/apiClient.test.ts` and `tests/chatHistory.test.ts` exist and get new cases.

| #   | Test case                                                                                                                                                                           | Requirement                               | Scenario                                              | Technique              | Level         | Existing / new                       | Why it's needed                                                                     |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------- | ---------------------- | ------------- | ------------------------------------ | ----------------------------------------------------------------------------------- |
| 1   | `missingForOutfit`: top + bottom + shoes → `[]`; dress + shoes → `[]`                                                                                                               | OR: complete outfits                      | Top, bottom and shoes; Dress and shoes                | Equivalence classes    | unit          | new                                  | The two valid shapes; a wrong rule would reject good outfits                        |
| 2   | `missingForOutfit`: no shoes → `["shoes"]`; top only → `["bottom", "shoes"]`; `[]` → `["top and bottom, or a dress", "shoes"]`; accessories only → same; bottom + shoes → `["top"]` | OR: complete outfits                      | Claude picks an incomplete outfit                     | Boundary (0/1 of each) | unit          | new                                  | Catches an incomplete outfit slipping through, and gives the "what's missing" words |
| 3   | `todayWeather` reads Open-Meteo; returns `null` on non-200, bad shape, network error                                                                                                | OR: weather                               | Weather shown; Weather unavailable                    | Failure cases          | unit          | new (restored from `3bb4e8a`)        | Wrong numbers or a crash on an outage                                               |
| 4   | `closetSummary`: one line per item with id, type, colours, warmth, wear; grouped by category                                                                                        | OR: weather (input to call 2)             | Ask in the chat                                       | Equivalence            | unit          | new (restored from `3bb4e8a`)        | Call 2 can only choose ids it sees                                                  |
| 5   | `recentSince(2026-12-09)` = `2026-12-07`; item worn 12-07 excluded, worn 12-06 kept                                                                                                 | OR: recently worn                         | Worn yesterday; Worn 3 days ago                       | Boundary               | unit          | new                                  | Off-by-one on the 3-day window                                                      |
| 6   | `chooseCandidates`: keeps allowed ids only, unique, first 16; schema enum = allowed ids                                                                                             | OR: calls bounded                         | Cost of one recommendation                            | Boundary (16/17)       | unit          | new                                  | More than 16 photos, or a recently worn / unknown id reaching call 3                |
| 7   | `pickOutfit`: sends ≤ 16 images, schema enum = candidate ids; returns items + reason                                                                                                | OR: calls bounded                         | Cost of one recommendation                            | Equivalence            | unit          | new                                  | Item outside the candidates                                                         |
| 8   | `recommendOutfit`, weather `null` → "couldn't get today's weather…try again later"; `askJson` not called                                                                            | OR: weather                               | Weather unavailable                                   | Failure                | unit          | new                                  | Paying for Claude calls with no weather                                             |
| 9   | `recommendOutfit`, all shoes worn yesterday → text names shoes; `askJson` not called                                                                                                | OR: recently worn                         | No unworn shoes                                       | Failure                | unit          | new                                  | Wasted calls and a vague message                                                    |
| 10  | `recommendOutfit`, call 2's candidates have no shoes → "couldn't put together a complete outfit"; `askJson` called once                                                             | OR: calls bounded                         | No automatic retry                                    | Failure                | unit          | new                                  | A 4th call (retry) or a call 3 that can't succeed                                   |
| 11  | `recommendOutfit`, call 3 picks no shoes → same message, no collage file written                                                                                                    | OR: complete outfits                      | Claude picks an incomplete outfit                     | Failure                | unit          | new                                  | Showing an incomplete outfit                                                        |
| 12  | `recommendOutfit` happy path: text has low/high, reason, item names; collage file exists; `askJson` called twice; outfits table unchanged                                           | OR: recommend; weather; suggestion        | Ask in the chat; Weather shown; Stats unchanged       | Equivalence            | unit          | new                                  | The main path, and that nothing is saved as worn                                    |
| 13  | `makeItemsCollage`: JPEG, white canvas, no photo column, size fits the item count                                                                                                   | OR: recommend                             | Ask in the chat                                       | Equivalence            | unit          | new (`itemsCollage.test.ts`)         | Broken or empty collage                                                             |
| 14  | Recommendation collage file names: `isRecommendationFile` accepts `2026-12-09-<id>.jpg`, rejects `../closet.db`, `x.png`                                                            | CA: image in a reply                      | Reply with an image                                   | Failure (bad input)    | unit          | new                                  | Path traversal through the new route                                                |
| 15  | `chat()`: Claude asks for `recommend_outfit` → 1 Claude call, conversation ends `tool_use` → `tool_result` → assistant text, returns `image`                                        | CA: reply to a message; OR: calls bounded | Cost of one recommendation                            | State transition       | unit          | new                                  | A 4th call, or a stored conversation the API rejects next turn                      |
| 16  | `chat()`: plain reply → 1 call, no `image` key                                                                                                                                      | CA: reply to a message                    | Question about the app                                | Equivalence            | unit          | new                                  | The tool breaks ordinary chat                                                       |
| 17  | Chat prompt says outfit questions for today are in scope and other days are not                                                                                                     | CA: scope                                 | Outfit question is in scope                           | Equivalence            | unit          | new                                  | The model declines or recommends for tomorrow                                       |
| 18  | `sendMessage` returns `image` when the server sends one                                                                                                                             | CA: image in a reply                      | Reply with an image                                   | Equivalence            | unit          | new (in `apiClient.test.ts`)         | Image dropped between server and UI                                                 |
| 19  | Chat with `/api/chat` faked (`page.route`) returning an image: collage shown under the reply, still shown after reload; next request's `messages` has no image                      | CA: image in a reply                      | Reply with an image; Next turn after a recommendation | State (reload)         | E2E           | new (`e2e/chat.spec.ts`)             | Rendering and localStorage need a real browser                                      |
| 20  | Real Claude: "what should I wear today?" → collage + low/high + reason; "what should I wear tomorrow?" → today only; "capital of France?" still declined                            | OR: recommend; CA: scope                  | Ask in the chat; Only today; Off-topic question       | Equivalence            | in-app recipe | new (`features/recommend-outfit.md`) | Claude's real judgement (tool choice, outfit quality) can't be faked                |

**Left out**

- A real call to Open-Meteo in tests: flaky and outside our control; row 20 uses it once.
- Vancouver date vs server date near midnight: accepted in design.md.
- Every pair of categories missing (top, bottom, dress…) in `recommendOutfit`: one case (shoes, row 9) covers the
  path; the words for each gap are covered by row 2.
- Call 2/3 returning malformed JSON: already handled by `askJson` → `LlmReplyError` → red message (existing
  `llm-client.test.ts` and the chat-assistant "Show failures" requirement).

**SPEC GAPs:** none. Row 14 (bad file names) is a safety check from design.md, not user-visible behavior.

## 1. Outfit rules, weather and closet text

- [x] 1.1 Complete-outfit rule (test plan rows 1–2)
  - Files: create `src/lib/outfitRules.ts`, `tests/outfitRules.test.ts`
  - Interfaces: produces `missingForOutfit(items: Pick<Item, "category">[]): string[]` (`[]` = complete). Words:
    `"shoes"`, `"bottom"` (has a top, no bottom, no dress), `"top"` (has a bottom, no top, no dress),
    `"top and bottom, or a dress"` (none of the three). Categories: `upper_body`, `lower_body`, `dress`, `shoes`.
  - Failing tests first: `missingForOutfit([upper_body, lower_body, shoes])` → `[]`; `[dress, shoes]` → `[]`;
    `[upper_body, lower_body]` → `["shoes"]`; `[upper_body]` → `["bottom", "shoes"]`; `[]` and
    `[accessories]` → `["top and bottom, or a dress", "shoes"]`; `[lower_body, shoes]` → `["top"]`
  - Then the code.
- [x] 1.2 Bring back the weather lookup (row 3)
  - Files: restore `src/lib/weather.ts` and `tests/weather.test.ts` from `3bb4e8a`; add `Weather` type to
    `src/lib/types.ts` (`{ place: string; date: string; feelsLikeLowC: number; feelsLikeHighC: number }`)
  - Interfaces: produces `todayWeather(fetchFn?): Promise<Weather | null>`, `WEATHER_PLACE`
  - Change: the header and `todayWeather` doc say a failure stops the recommendation (was "goes on without it").
  - Run `npx vitest run tests/weather.test.ts` → pass.
- [x] 1.3 Bring back the closet text (row 4)
  - Files: restore `src/lib/closetSummary.ts`, `tests/closetSummary.test.ts` from `3bb4e8a`; fix the header to say
    "candidate prompt" instead of "outfit-plan prompt"
  - Interfaces: produces `closetSummary(items: Item[], stats: Map<number, WearStat>, tax: Taxonomy): string`
  - Run `npx vitest run tests/closetSummary.test.ts` → pass.

## 2. Claude calls 2 and 3

- [x] 2.1 Choose candidates from text (row 6)
  - Files: create `src/lib/llm/recommend.ts`, `src/lib/llm/prompts/recommend.ts`, `tests/llm-recommend.test.ts`
  - Interfaces: consumes `askJson` (`lib/llm/client`), `Weather`. Produces `candidatesSchema(allowedIds: number[])`,
    `candidatesPrompt(weather: Weather, closet: string): string`, and
    `chooseCandidates(weather: Weather, closet: string, allowed: Item[]): Promise<Item[]>`
  - Schema: `{ candidate_ids: string[] }`, items `enum` of the allowed ids as strings. Prompt = design.md's call 2
    wording with `{low}`/`{high}` rounded to whole °C, then the closet text.
  - Failing tests first: schema rejects an id not allowed; prompt contains `"feels like 3 to 9 °C"` for 2.6/9.4 and
    the closet text; with `askJson` mocked to return 18 ids including a duplicate, result has 16 unique `Item`s in
    the returned order; `askJson` called with effort `"medium"`.
- [x] 2.2 Pick the outfit from photos (row 7)
  - Files: same as 2.1
  - Interfaces: produces `outfitSchema(candidates: Item[])`, `pickOutfitPrompt(weather: Weather): string`,
    `pickOutfit(weather: Weather, candidates: Item[]): Promise<{ items: Item[]; reason: string }>`
  - Content: prompt text, then per candidate `Candidate <id>: <item_type>` + `imageBlock(await resizedPhoto(c, 480),
"image/webp")` (as `matchItem` does). Schema `{ item_ids: string[] (enum candidate ids), reason: string }`.
  - Failing tests first (mock `askJson` and `resizedPhoto`): 3 candidates → 3 image blocks sent; returns the
    `Item`s for the ids in the reply and the reason; schema rejects a non-candidate id.

## 3. The recommendation

- [x] 3.1 Items-only collage (row 13)
  - Files: modify `src/lib/collage.ts`; create `tests/itemsCollage.test.ts` (needs a temp data folder before import)
  - Interfaces: produces `makeItemsCollage(items: Item[]): Promise<Buffer>` (JPEG). Same cell drawing as
    `makeCollage` (pull the per-item loop into a shared helper), items in `sortForCollage` order, no photo column.
  - Failing test first: 4 items → a JPEG whose width ≤ 1200 and height ≤ 1500, white top-left pixel.
- [x] 3.2 Store and find recommendation collages (row 14)
  - Files: modify `src/lib/paths.ts` (`RECOMMENDATIONS_DIR = <DATA_DIR>/recommendations`), `src/lib/storage.ts`,
    `tests/storage.test.ts` (new file)
  - Interfaces: produces `saveRecommendationCollage(jpeg: Buffer, date: string): string` (returns the file name
    `<date>-<8 hex>.jpg`, creates the folder) and `recommendationFile(name: string): string | undefined` (full
    path, or `undefined` unless the name matches `/^\d{4}-\d{2}-\d{2}-[0-9a-f]{8}\.jpg$/`)
  - Failing tests first: saved file exists and its name matches; `recommendationFile("../closet.db")`,
    `("x.png")` → `undefined`.
- [x] 3.3 The flow (rows 5, 8–12)
  - Files: create `src/lib/recommend.ts`, `tests/recommend.test.ts`
  - Interfaces: consumes 1.1–3.2, `listItems`, `wearStats`, `taxonomy`, `localDate`/`ymd`. Produces
    `recentSince(now: Date): string` (today − 2 days) and
    `recommendOutfit(opts?: { now?: Date; fetchFn?: typeof fetch }): Promise<{ text: string; image?: string }>`;
    `image` = `/api/recommendations/<file>`.
  - Order: weather → items minus those whose all-time `wearStats()` last worn ≥ `recentSince(now)` → `missingForOutfit` → call 2 →
    `missingForOutfit(candidates)` → call 3 → `missingForOutfit(outfit)` → collage → text.
  - Texts: weather `null` → `"I couldn't get today's weather, so I can't suggest an outfit. Please try again
later."`; nothing unworn → `"I can't make a complete outfit from what you haven't worn in the last 3 days:
no <missing joined by " or ">."`; a failed check after a Claude call → `"I couldn't put together a complete
outfit. Please try again."`; success → `"Today in Vancouver it feels like <low> to <high> °C.\n\n<reason>\n\n"`
    - a bullet per item `item_type`.
  - Failing tests first (temp data dir, `askJson` mocked, `fetchFn` faked; `now` = 2026-12-09): `recentSince` →
    `"2026-12-07"`; the six cases in rows 8–12 with their exact texts and `askJson` call counts (0, 0, 1, 2, 2);
    happy path: the item worn 2026-12-07 is not in call 2's closet text, the one worn 2026-12-06 is; the image
    file exists; `outfits` row count unchanged.

## 4. Chat tool and image in the reply

- [x] 4.1 `recommend_outfit` tool in the chat (rows 15–17)
  - Files: modify `src/lib/llm/chat.ts`, `src/lib/llm/prompts/chat.ts`; create `tests/llm-chat.test.ts`
  - Interfaces: consumes `recommendOutfit`. `chat()` now returns `{ text: string; messages; image?: string }`.
  - Tool: name `recommend_outfit`, no input (`{ type: "object", properties: {} }`), description: suggest one outfit
    for today from the wardrobe. When Claude calls it: run it, push the `tool_result` (the tool's text), push
    `{ role: "assistant", content: text }`, return without another Claude call.
  - Prompt: add "recommending an outfit for today (use the tool; for any other day say you can only do today)" to
    what the chat helps with.
  - Failing tests first (mock `claude()` and `recommendOutfit`): tool_use reply → `create` called once,
    `messages` ends with assistant tool_use, user tool_result, assistant text; `image` returned. Plain text reply →
    `create` once, no `image`. `CHAT_SYSTEM_PROMPT` contains `recommend_outfit` and `today`.
- [x] 4.2 API: image in the reply, serve collages (row 14 route side)
  - Files: modify `src/app/api/chat/route.ts` (passes `chat()` result through, comment says `image?`); create
    `src/app/api/recommendations/[file]/route.ts` (GET → JPEG via `recommendationFile`, 404 otherwise, same headers
    as the outfit collage route)
  - Test: `tests/recommendationsRoute.test.ts` (saved collage → 200 JPEG; missing or bad name → 404).
- [x] 4.3 Show the image in the chat (rows 18–19)
  - Files: modify `src/lib/apiClient.ts` (`sendMessage` type `{ text; messages; image?: string }`),
    `src/components/chat/useChatActions.ts` (`sendText` adds `attachment: { type: "image", url: reply.image }` when
    present), `tests/apiClient.test.ts`; create `e2e/chat.spec.ts`
  - Failing tests first: `sendMessage` returns `image` from a faked fetch. E2E (fake `/api/chat` with `page.route`,
    image = a seeded item photo URL): send "what should I wear today?" → the reply text and an `img` are shown;
    reload → both still shown; send "thanks" → the faked route sees `messages` with no image field.
  - Run `npm run test:e2e` → pass.

## 5. Verification

- [x] 5.1 Eval unchanged: run `npm run eval` (cached, free) on `main` and after; report both accuracies (no tagging
      prompt changed, so they should match)
- [x] 5.2 In-app check (row 20): add `.claude/skills/verify-closet-agent/features/recommend-outfit.md` (and the
      image note in `features/chat.md`), then run it with the verify-closet-agent skill. Real Claude: 3 messages ≈
      5 calls (3 + 1 + 1). Capture the collage reply screenshot and ARIA snapshot; check
      Stats and Calendar unchanged.

`openspec/config.yaml` (location fixed to Vancouver) was already updated during design.

## Workflow follow-up

- Run the `reviewer` agent on the change, fix critical and important findings (each code fix with a failing test
  first), then `openspec-archive-change`.
