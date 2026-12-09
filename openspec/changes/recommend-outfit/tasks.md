# Tasks

## Test plan (approve before applying)

Claude and Open-Meteo are faked in unit, integration and e2e tests (no cost). Real Claude is used only in the
in-app check (#20, 3 calls per run).

| #   | Test case                                                                                                                                | Requirement                                           | Scenario                                | Technique                | Level                                     | Existing / new                             | Why it's needed                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------- | ------------------------ | ----------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------- |
| 1   | Weather URL asks for Vancouver feels-like low/high; a reply is parsed, an odd reply gives null                                           | Fit today's weather                                   | Weather shown                           | Equivalence classes      | Unit                                      | New (from `3bb4e8a`)                       | Wrong place or field names give wrong temperatures               |
| 2   | Closet summary: one line per item with id, type, colours, pattern, warmth, wear history                                                  | Recommend today's outfit                              | Ask in the chat                         | Equivalence classes      | Unit                                      | New (from `3bb4e8a`)                       | Claude can't choose items it can't see, or picks by the wrong id |
| 3   | Call 2 answer: ids not in the list dropped, duplicates removed, at most 16 kept                                                          | Keep Claude calls bounded                             | Cost of one recommendation              | Boundary (0, 16, 20 ids) | Unit                                      | New                                        | More than 16 photos sent, or invented items                      |
| 4   | Call 3 answer: ids must be among the candidates; an empty pick is an error                                                               | Recommend today's outfit                              | Ask in the chat                         | Failure case             | Unit                                      | New                                        | An outfit with items Claude never saw, or with nothing in it     |
| 5   | Items-only collage: same order as outfit collages, no photo column, fits the canvas                                                      | Recommend today's outfit                              | Ask in the chat                         | Boundary (1, 4, 8 items) | Unit                                      | New                                        | A broken or empty collage                                        |
| 6   | Recommendation collage files: saved under `recommendations/`, served by name; a bad name (`../x`) is refused                             | Recommend today's outfit                              | Ask in the chat                         | Failure case             | Integration                               | New                                        | Files written or read outside the folder                         |
| 7   | Full flow: weather → summary → call 2 → call 3 → collage; reply has the low/high, the reason and the item names                          | Recommend today's outfit; Fit today's weather         | Ask in the chat; Weather shown          | Equivalence classes      | Integration (Claude + weather faked)      | New                                        | The steps not joined up, or missing parts in the reply           |
| 8   | Weather fails: "Couldn't get today's weather…", no Claude call made by the tool                                                          | Fit today's weather                                   | Weather unavailable                     | Failure case             | Integration                               | New                                        | Paid calls wasted when the outfit can't fit the weather anyway   |
| 9   | An item worn yesterday is not in call 2's list; one worn 3 days ago is                                                                   | Leave out recently worn items                         | Worn yesterday; Worn 3 days ago         | Boundary (2 vs 3 days)   | Integration (temp DB)                     | New                                        | Off-by-one in "last 3 days"                                      |
| 10  | Call 2 says it can't form an outfit: the reply names what's missing, call 3 is not made                                                  | Leave out recently worn items                         | Nothing left to make an outfit          | Failure case             | Integration                               | New                                        | A half outfit, or a wasted call                                  |
| 11  | After a recommendation, no outfit row is added and wear stats are unchanged                                                              | Recommendation is only a suggestion                   | Stats unchanged                         | State transition         | Integration                               | New                                        | A suggestion counted as worn                                     |
| 12  | One request = 3 Claude calls (1 chat + 2 tool), ≤ 16 photos in call 3                                                                    | Keep Claude calls bounded                             | Cost of one recommendation              | Boundary                 | Integration (Claude faked, calls counted) | New                                        | Extra paid calls going unnoticed                                 |
| 13  | `chat()` with the tool: ends the turn with the tool's text (no 4th call); stored conversation is tool_use → tool_result → assistant text | Reply to a message                                    | Reply with an image                     | State transition         | Unit (Claude faked)                       | New                                        | A 4th call, or a conversation the API rejects next turn          |
| 14  | `/api/chat` returns `image` when the tool made a collage; `sendMessage` passes it on                                                     | Reply to a message                                    | Reply with an image                     | Equivalence classes      | Unit                                      | New                                        | The collage made but never shown                                 |
| 15  | Chat shows the reply text with the collage, and both are still there after reload                                                        | Reply to a message                                    | Reply with an image                     | State transition         | E2E (`/api/chat` faked in the browser)    | New                                        | Image lost on reload, or not shown                               |
| 16  | Chat prompt allows outfit questions for today only                                                                                       | Stay within the app's scope; Recommend today's outfit | Outfit question is in scope; Only today | —                        | Unit (prompt text)                        | New                                        | The prompt still telling Claude to decline                       |
| 17  | Off-topic questions still declined                                                                                                       | Stay within the app's scope                           | Off-topic question                      | —                        | In-app recipe (real Claude)               | Existing: chat recipe                      | Opening the scope too wide                                       |
| 18  | Earlier chat behaviour (history, new chat, errors) unchanged                                                                             | Reply to a message                                    | Question about the app                  | Regression               | Unit + E2E                                | Existing: `chatHistory`, `apiClient` tests | Breaking the chat while adding the tool                          |
| 19  | "What should I wear tomorrow?" → only-today reply, no outfit                                                                             | Recommend today's outfit                              | Only today                              | —                        | In-app recipe (real Claude)               | New (recipe step)                          | Claude's phrasing judgement; only real Claude can show it        |
| 20  | Full journey with real Claude and real weather: ask, get a sensible outfit                                                               | All                                                   | Ask in the chat                         | End to end               | In-app recipe (3 calls)                   | New                                        | Real prompts, real photos, real taste                            |

**Left out:** judging whether Claude's outfit looks good in automatic tests (only a person can, in #20); rain and
wind (out of scope); timing out a slow Claude call (no timeout exists for any Claude call today).

**SPEC GAP:** collage files in `database/recommendations/` are never deleted. Not visible to the user; left for
later.

## 1. Setup

- [ ] 1.1 Change `openspec/config.yaml` context to "Location is fixed to Vancouver for now; time comes from the
      server"; verify `openspec validate --all` passes

## 2. Weather and closet summary

- [ ] 2.1 Bring back `web/src/lib/weather.ts` from `3bb4e8a` (today's feels-like low/high, 5 s timeout, `null` on
      failure) with its `Weather` type; verify test #1 passes
- [ ] 2.2 Bring back `web/src/lib/closetSummary.ts` from `3bb4e8a`; verify test #2 passes

## 3. Claude calls 2 and 3

- [ ] 3.1 Add `web/src/lib/llm/prompts/recommend.ts` (call 2 prompt as in design.md, call 3 prompt) and
      `web/src/lib/llm/recommend.ts` (`chooseCandidates`, `pickOutfit`, their schemas, the id checks); verify tests
      #3 and #4 pass

## 4. Collage and files

- [ ] 4.1 Add `makeItemsCollage(items)` to `web/src/lib/collage.ts` (no photo column, same item order); verify
      test #5 passes
- [ ] 4.2 Save recommendation collages under `database/recommendations/` (`lib/storage.ts`, `lib/paths.ts`) and add
      `GET /api/recommendations/[file]`; verify test #6 passes

## 5. The recommendation flow

- [ ] 5.1 Add `web/src/lib/recommend.ts` (`recommendOutfit()`: weather → drop items worn since today − 2 days →
      call 2 → call 3 → collage → reply text); verify tests #7–#12 pass (Claude and weather faked, temp data folder)

## 6. Chat tool and image replies

- [ ] 6.1 Add the `recommend_outfit` tool to `web/src/lib/llm/chat.ts`, ending the turn with the tool's text, and
      update `prompts/chat.ts` (outfit questions in scope, today only); verify tests #13 and #16 pass
- [ ] 6.2 Return `image` from `/api/chat`, pass it through `lib/apiClient.ts` and show it in
      `components/chat/useChatActions.ts` (types in `lib/types.ts`); verify test #14 passes
- [ ] 6.3 Add `web/e2e/outfit-recommendation.spec.ts` (`/api/chat` faked in the browser); verify test #15 passes

## 7. Checks and in-app verification

- [ ] 7.1 Run `npm run lint && npm run typecheck && npm test && npm run test:e2e` from `closet-agent/web`; verify
      all pass (#18)
- [ ] 7.2 Add a feature recipe `.claude/skills/verify-closet-agent/features/outfit-recommendation.md` and run it
      with the verify-closet-agent skill (3 real Claude calls per run): ask for today's outfit (#20), ask for
      tomorrow (#19), ask an off-topic question (#17); verify the results and save evidence in `.verify/<run>/`

## Workflow follow-up

- Archive the change after the checks pass; confirm `outfit-recommendation` appears in `openspec/specs/` and the
  chat-assistant changes are merged.
